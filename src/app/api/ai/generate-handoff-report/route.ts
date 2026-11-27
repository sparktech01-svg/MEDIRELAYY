import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const logs: { level: "log" | "warn" | "error"; msg: string }[] = [];
  const log   = (msg: string) => { console.log(msg);   logs.push({ level: "log",   msg }); };
  const warn  = (msg: string) => { console.warn(msg);  logs.push({ level: "warn",  msg }); };
  const error = (msg: string) => { console.error(msg); logs.push({ level: "error", msg }); };

  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
    const geminiApiKey = process.env.GEMINI_API_KEY;

    // ── ENV diagnostics ───────────────────────────────────────────────────────
    log("[MediRelay] generate-handoff-report called");
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL)             warn("[MediRelay] ⚠️  NEXT_PUBLIC_SUPABASE_URL is NOT set");
    if (!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) warn("[MediRelay] ⚠️  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is NOT set");
    if (!geminiApiKey) warn("[MediRelay] ⚠️  GEMINI_API_KEY is NOT set — will use local text summary, NO AI narration");
    else               log( "[MediRelay] ✅ GEMINI_API_KEY found (length: " + geminiApiKey.length + ")");

    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });

    const body = await req.json();
    const { patient_id } = body as { patient_id?: string };

    if (!patient_id) {
      return NextResponse.json({ error: "patient_id is required" }, { status: 400 });
    }

    const { data: patient } = await supabase.from("patients").select("*").eq("id", patient_id).maybeSingle();
    if (!patient) {
      return NextResponse.json({ error: "Patient not found" }, { status: 404 });
    }

    const [
      { data: consultations },
      { data: prescriptions },
      { data: labReports },
      { data: imagingReports },
      { data: appointments },
    ] = await Promise.all([
      supabase.from("consultations").select("*").eq("patient_id", patient_id).order("consultation_date", { ascending: false }),
      supabase.from("prescriptions").select("*, prescription_medicines(*)").eq("patient_id", patient_id).order("prescription_date", { ascending: false }),
      supabase.from("lab_reports").select("*, lab_report_parameters(*)").eq("patient_id", patient_id).order("report_date", { ascending: false }),
      supabase.from("imaging_reports").select("*").eq("patient_id", patient_id).order("imaging_date", { ascending: false }),
      supabase.from("appointments").select("*").eq("patient_id", patient_id).order("appointment_date", { ascending: false }),
    ]);

    let summaryText = "";
    const missingInfo: string[] = [];

    if (!patient.known_allergies || patient.known_allergies === "None") {
      missingInfo.push("Allergies not recorded or none reported");
    }
    if (!consultations?.length) missingInfo.push("No consultation history available");
    if (!prescriptions?.length) missingInfo.push("No prescription history available");
    if (!labReports?.length) missingInfo.push("No laboratory reports available");
    if (!imagingReports?.length) missingInfo.push("No imaging reports available");

    if (geminiApiKey) {
      try {
        log("[MediRelay] 🤖 Calling Gemini to narrate handoff report...");
        summaryText = await summarizeWithGemini(geminiApiKey, {
          patient, consultations, prescriptions, labReports, imagingReports, appointments,
        }, log);
        log("[MediRelay] ✅ Gemini handoff summary generated successfully");
      } catch (geminiErr) {
        error("[MediRelay] ❌ Gemini handoff FAILED: " + String(geminiErr));
        warn("[MediRelay] ⚠️  Falling back to local text summary");
        summaryText = buildLocalSummary({ patient, consultations, prescriptions, labReports, imagingReports, appointments });
      }
    } else {
      warn("[MediRelay] ⚠️  No GEMINI_API_KEY — using local text summary (no AI narration)");
      summaryText = buildLocalSummary({ patient, consultations, prescriptions, labReports, imagingReports, appointments });
    }

    const summaryJson = {
      patient: {
        full_name: patient.full_name,
        medi_relay_id: patient.medi_relay_id,
        date_of_birth: patient.date_of_birth,
        gender: patient.gender,
        blood_group: patient.blood_group,
        known_allergies: patient.known_allergies,
      },
      consultations_count: consultations?.length || 0,
      prescriptions_count: prescriptions?.length || 0,
      lab_reports_count: labReports?.length || 0,
      imaging_reports_count: imagingReports?.length || 0,
      appointments_count: appointments?.length || 0,
    };

    const { data: saved, error: insertErr } = await supabase.from("medical_handoff_reports").insert({
      patient_id,
      medi_relay_id: patient.medi_relay_id,
      summary: summaryJson,
      summary_text: summaryText,
      missing_info: missingInfo,
    }).select("id").single();

    return NextResponse.json({
      ok: true,
      report_id: saved?.id || "local",
      summary_text: summaryText,
      missing_info: missingInfo,
      summary: summaryJson,
      logs,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    error(`[MediRelay] ❌ Unhandled error in generate-handoff-report: ${message}`);
    return NextResponse.json({ error: message, logs }, { status: 500 });
  }
}

function buildLocalSummary(data: {
  patient: Record<string, string | null>;
  consultations: Record<string, unknown>[] | null;
  prescriptions: Record<string, unknown>[] | null;
  labReports: Record<string, unknown>[] | null;
  imagingReports: Record<string, unknown>[] | null;
  appointments: Record<string, unknown>[] | null;
}): string {
  const p = data.patient;
  let text = "MEDICAL HANDOFF REPORT\n";
  text += "=======================\n\n";
  text += `Patient: ${p.full_name}\n`;
  text += `MediRelay ID: ${p.medi_relay_id}\n`;
  if (p.date_of_birth) text += `Date of Birth: ${p.date_of_birth}\n`;
  if (p.gender) text += `Gender: ${p.gender}\n`;
  if (p.blood_group) text += `Blood Group: ${p.blood_group}\n`;
  text += `\nKNOWN ALLERGIES\n----------------\n${p.known_allergies || "Not recorded"}\n`;

  text += `\nCONSULTATION HISTORY (${data.consultations?.length || 0})\n`;
  if (data.consultations?.length) {
    for (const c of data.consultations) {
      text += `\n${c.consultation_date} — ${c.hospital_id} — ${c.doctor_name}\n`;
      text += `  Diagnosis: ${c.diagnosis || "Not recorded"}\n`;
      text += `  Symptoms: ${c.symptoms || "Not recorded"}\n`;
      text += `  Treatment: ${c.treatment_advice || "Not recorded"}\n`;
    }
  } else {
    text += "No consultation history recorded.\n";
  }

  text += `\nPRESCRIPTIONS (${data.prescriptions?.length || 0})\n`;
  if (data.prescriptions?.length) {
    for (const pr of data.prescriptions) {
      text += `\n${pr.prescription_date} — ${pr.doctor_name}\n`;
      const meds = (pr.prescription_medicines as Record<string, unknown>[]) || [];
      for (const m of meds) {
        text += `  • ${m.medicine_name} ${m.dosage || ""} — ${m.frequency || ""}\n`;
      }
    }
  } else {
    text += "No prescription history recorded.\n";
  }

  text += `\n--- END OF REPORT ---\n`;
  return text;
}

async function summarizeWithGemini(
  apiKey: string,
  data: Record<string, unknown>,
  log: (msg: string) => void = console.log
): Promise<string> {
  const prompt = `You are a medical summary assistant. Organize the following patient clinical records into a clear, structured medical handoff summary. Return plain text only. Do not diagnose or prescribe.
PATIENT RECORDS:
${JSON.stringify(data, null, 2)}`;

  // Candidate models in fallback order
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
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2 },
          }),
        }
      );

      if (resp.ok) {
        const json = await resp.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      } else {
        log(`[MediRelay] ⚠️  Model ${model} returned HTTP ${resp.status}`);
      }
    } catch {
      // try next model
    }
  }

  throw new Error("Gemini API call failed across all fallback models");
}
