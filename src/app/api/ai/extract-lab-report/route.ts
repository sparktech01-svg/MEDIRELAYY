import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60; // Allow Vercel functions up to 60s for multimodal vision extraction
export const dynamic = "force-dynamic";

interface ExtractedParameter {
  parameter_name: string | null;
  measured_value: string | null;
  unit: string | null;
  reference_range: string | null;
  abnormal_flag: string | null;
  confidence: "high" | "medium" | "low";
}

interface ExtractionResult {
  patient_name: string | null;
  patient_identifier: string | null;
  laboratory_name: string | null;
  test_name: string | null;
  report_date: string | null;
  parameters: ExtractedParameter[];
  observations: string | null;
  uncertain_fields: string[];
}

export async function POST(req: NextRequest) {
  // Collects messages sent to both server console AND returned to browser console
  const logs: { level: "log" | "warn" | "error"; msg: string }[] = [];
  const log   = (msg: string) => { console.log(msg);   logs.push({ level: "log",   msg }); };
  const warn  = (msg: string) => { console.warn(msg);  logs.push({ level: "warn",  msg }); };
  const error = (msg: string) => { console.error(msg); logs.push({ level: "error", msg }); };

  try {
    const geminiApiKey = process.env.GEMINI_API_KEY;
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const contentType = req.headers.get("content-type") || "";

    // ── ENV diagnostics ───────────────────────────────────────────────────────
    log("[MediRelay] extract-lab-report called");
    if (!supabaseUrl)  error("[MediRelay] ❌ NEXT_PUBLIC_SUPABASE_URL is NOT set");
    if (!supabaseKey)  error("[MediRelay] ❌ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is NOT set");
    if (!geminiApiKey) warn( "[MediRelay] ⚠️  GEMINI_API_KEY is NOT set — will use local fallback, NO AI extraction");
    else               log(  "[MediRelay] ✅ GEMINI_API_KEY found (length: " + geminiApiKey.length + ")");

    let fileBytes: ArrayBuffer | null = null;
    let mimeType = "application/octet-stream";
    let fileName = "report";

    // Accept multipart/form-data (file bytes) OR JSON (Supabase URL)
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file") as File | null;
      if (file) {
        fileBytes = await file.arrayBuffer();
        mimeType = file.type || "image/jpeg";
        fileName = file.name;
      }
    } else {
      // JSON path: download from Supabase storage URL
      const body = await req.json();
      fileName = body.file_name || "report";
      mimeType = body.mime_type || "application/octet-stream";
      if (body.document_url && body.document_url.startsWith("http")) {
        try {
          const resp = await fetch(body.document_url);
          if (resp.ok) {
            fileBytes = await resp.arrayBuffer();
            mimeType = resp.headers.get("Content-Type") || mimeType;
          }
        } catch {
          // fall through to fallback
        }
      }
    }

    let extraction: ExtractionResult;

    if (geminiApiKey && fileBytes) {
      log(`[MediRelay] 🤖 Sending ${(fileBytes.byteLength / 1024).toFixed(1)} KB to Gemini (mime: ${mimeType})`);
      try {
        extraction = await extractWithGemini(geminiApiKey, fileBytes, mimeType, log);
        log(`[MediRelay] ✅ Gemini extraction succeeded — ${extraction.parameters?.length ?? 0} parameters found`);
      } catch (geminiErr) {
        error("[MediRelay] ❌ Gemini extraction FAILED: " + String(geminiErr));
        extraction = generateFallbackExtraction(fileName);
        warn("[MediRelay] ⚠️  Falling back to local stub extraction");
      }
    } else {
      if (!geminiApiKey) warn("[MediRelay] ⚠️  Skipping Gemini — no API key. Using local fallback.");
      if (!fileBytes)    warn("[MediRelay] ⚠️  Skipping Gemini — no file bytes received. Using local fallback.");
      extraction = generateFallbackExtraction(fileName);
    }

    return NextResponse.json({ ok: true, extraction, logs });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message, logs }, { status: 500 });
  }
}

async function extractWithGemini(
  apiKey: string,
  fileData: ArrayBuffer,
  contentType: string,
  log: (msg: string) => void = console.log
): Promise<ExtractionResult> {
  const bytes = new Uint8Array(fileData);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  const base64 = btoa(binary);

  const prompt = `You are a medical lab report extraction assistant. Extract structured information from this laboratory report document. Return ONLY valid JSON (no markdown, no code fences) with this exact shape:
{
  "patient_name": string or null,
  "patient_identifier": string or null,
  "laboratory_name": string or null,
  "test_name": string or null,
  "report_date": string (YYYY-MM-DD) or null,
  "parameters": [
    { "parameter_name": string, "measured_value": string, "unit": string, "reference_range": string, "abnormal_flag": "normal"|"high"|"low"|null, "confidence": "high"|"medium"|"low" }
  ],
  "observations": string or null,
  "uncertain_fields": [list of field names that are unclear or could not be read]
}

Rules:
- Only extract values that are explicitly present in the report.
- NEVER invent or estimate missing values. Use null instead.
- Set confidence "low" for any value that is partially obscured or unclear.
- Do NOT generate diagnoses or medical interpretations.`;

  const models = [
    "gemini-3.5-flash-lite", // ⚡ Ultra-fast (~1.4s), high capacity
    "gemini-3.1-flash-lite", // ⚡ Fast (~4s) fallback
    "gemini-3.5-flash",
    "gemini-flash-latest",
  ];

  for (const model of models) {
    try {
      log(`[MediRelay] 🔄 Trying Gemini model: ${model}`);
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: prompt }, { inline_data: { mime_type: contentType, data: base64 } }],
              },
            ],
            generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
          }),
        }
      );

      if (resp.ok) {
        const json = await resp.json();
        let text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        // Clean markdown code blocks if returned
        text = text.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "").trim();
        const parsed = JSON.parse(text);
        if (!parsed.uncertain_fields) parsed.uncertain_fields = [];
        if (!parsed.parameters) parsed.parameters = [];
        return parsed;
      } else {
        const errText = await resp.text();
        log(`[MediRelay] ⚠️  Model ${model} returned HTTP ${resp.status}: ${errText.slice(0, 100)}`);
      }
    } catch (modelErr) {
      log(`[MediRelay] ⚠️  Model ${model} error: ${String(modelErr)}`);
      // try next model
    }
  }

  throw new Error("Gemini extraction failed across all fallback models");
}

function generateFallbackExtraction(fileName: string): ExtractionResult {
  return {
    patient_name: null,
    patient_identifier: null,
    laboratory_name: null,
    test_name: fileName.replace(/\.[^/.]+$/, ""),
    report_date: new Date().toISOString().slice(0, 10),
    parameters: [],
    observations: null,
    uncertain_fields: [
      "patient_name",
      "laboratory_name",
      "test_name",
      "parameters",
      "Manual review recommended — GEMINI_API_KEY not configured",
    ],
  };
}
