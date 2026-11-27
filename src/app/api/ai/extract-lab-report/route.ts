import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    const geminiApiKey = process.env.GEMINI_API_KEY;

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });

    const body = await req.json();
    const { document_url, file_name, mime_type } = body as {
      document_url?: string;
      file_name?: string;
      mime_type?: string;
    };

    if (!document_url) {
      return NextResponse.json({ error: "document_url is required" }, { status: 400 });
    }

    let fileData: ArrayBuffer | null = null;
    let contentType = mime_type || "application/octet-stream";

    const pathParts = document_url.split("/object/medical-documents/");
    const objectPath = pathParts.length > 1 ? pathParts[1] : document_url.split("medical-documents/").pop();

    if (objectPath && !document_url.startsWith("http")) {
      const { data, error } = await supabase.storage.from("medical-documents").download(objectPath);
      if (!error && data) {
        fileData = await data.arrayBuffer();
      }
    } else {
      try {
        const resp = await fetch(document_url);
        if (resp.ok) {
          fileData = await resp.arrayBuffer();
          contentType = resp.headers.get("Content-Type") || contentType;
        }
      } catch {
        // Continue to fallback
      }
    }

    let extraction: ExtractionResult;

    if (geminiApiKey && fileData) {
      extraction = await extractWithGemini(geminiApiKey, fileData, contentType);
    } else {
      extraction = generateFallbackExtraction(file_name || "report");
    }

    return NextResponse.json({ ok: true, extraction });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function extractWithGemini(
  apiKey: string,
  fileData: ArrayBuffer,
  contentType: string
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

  const models = ["gemini-2.5-flash", "gemini-1.5-flash", "gemini-2.0-flash", "gemini-2.5-flash-lite"];

  for (const model of models) {
    try {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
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
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        const parsed = JSON.parse(text);
        if (!parsed.uncertain_fields) parsed.uncertain_fields = [];
        if (!parsed.parameters) parsed.parameters = [];
        return parsed;
      }
    } catch {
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
      "Manual review recommended",
    ],
  };
}
