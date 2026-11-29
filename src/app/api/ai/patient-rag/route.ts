import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { medi_relay_id, question, chat_history } = await req.json();

    if (!medi_relay_id || !question) {
      return NextResponse.json({ error: "Missing medi_relay_id or question" }, { status: 400 });
    }

    const geminiApiKey = process.env.GEMINI_API_KEY;
    if (!geminiApiKey) {
      return NextResponse.json({ error: "GEMINI_API_KEY is not configured" }, { status: 500 });
    }

    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);

    // 1. Generate embedding vector for the question
    let questionEmbedding: number[] = [];
    try {
      const embedResp = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-goog-api-key": geminiApiKey,
          },
          body: JSON.stringify({
            model: "models/text-embedding-004",
            content: { parts: [{ text: question }] },
          }),
        }
      );
      if (embedResp.ok) {
        const embedJson = await embedResp.json();
        questionEmbedding = embedJson?.embedding?.values || [];
      }
    } catch (embedErr) {
      console.warn("[PatientRAG] Embedding failed, falling back to direct context fetch:", embedErr);
    }

    // 2. Fetch Relevant Context: Either via pgvector match RPC or direct patient records fetch
    let contextDocuments: string[] = [];

    if (questionEmbedding.length > 0) {
      try {
        const { data: matchedRecords, error: matchError } = await supabase.rpc(
          "match_patient_records",
          {
            query_embedding: questionEmbedding,
            match_mri: medi_relay_id,
            match_count: 5,
            similarity_threshold: 0.3,
          }
        );

        if (!matchError && matchedRecords && matchedRecords.length > 0) {
          contextDocuments = matchedRecords.map(
            (r: { source_table: string; content: string; similarity: number }) =>
              `[SOURCE: ${r.source_table}] ${r.content}`
          );
        }
      } catch (rpcErr) {
        console.warn("[PatientRAG] pgvector RPC not available, querying tables directly:", rpcErr);
      }
    }

    // Fallback context from live tables if vector table has no data yet
    if (contextDocuments.length === 0) {
      const [patientRes, labsRes, consultRes] = await Promise.all([
        supabase.from("patients").select("*").eq("medi_relay_id", medi_relay_id).maybeSingle(),
        supabase
          .from("lab_reports")
          .select("*, lab_report_parameters(*)")
          .eq("medi_relay_id", medi_relay_id)
          .order("report_date", { ascending: false })
          .limit(3),
        supabase
          .from("consultations")
          .select("*")
          .eq("medi_relay_id", medi_relay_id)
          .order("consultation_date", { ascending: false })
          .limit(3),
      ]);

      if (patientRes.data) {
        const p = patientRes.data;
        contextDocuments.push(
          `[PATIENT PROFILE] Name: ${p.full_name}, MediRelay ID: ${p.medi_relay_id}, DOB: ${p.date_of_birth}, Gender: ${p.gender}, Blood Group: ${p.blood_group}, Known Allergies: ${p.known_allergies || "None"}, Emergency Info: ${p.emergency_info || "None"}`
        );
      }

      if (labsRes.data && labsRes.data.length > 0) {
        labsRes.data.forEach((l: any) => {
          const params = (l.lab_report_parameters || [])
            .map(
              (param: any) =>
                `${param.parameter_name}: ${param.measured_value} ${param.unit} (Ref: ${param.reference_range || "N/A"}, Flag: ${param.abnormal_flag || "normal"})`
            )
            .join("; ");
          contextDocuments.push(
            `[LAB REPORT] Test: ${l.test_name}, Lab: ${l.laboratory_name}, Date: ${l.report_date}. Parameters: [${params}]. Notes: ${l.observations || "None"}`
          );
        });
      }

      if (consultRes.data && consultRes.data.length > 0) {
        consultRes.data.forEach((c: any) => {
          contextDocuments.push(
            `[CONSULTATION] Date: ${c.consultation_date}, Doctor: ${c.doctor_name}, Symptoms: ${c.symptoms || "None"}, Diagnosis: ${c.diagnosis || "None"}, Advice: ${c.treatment_advice || "None"}`
          );
        });
      }
    }

    const groundedContext = contextDocuments.join("\n\n");

    // 3. Synthesize Grounded Medical Answer with Gemini
    const systemInstruction = `You are the MediRelay Clinical Health Assistant for patient with ID "${medi_relay_id}".
Your role is to answer patient inquiries based strictly on their verified health records provided in the context.

STRICT GROUNDING RULES:
1. ONLY state facts and numbers explicitly mentioned in the context.
2. If the user asks about something not present in their records, clearly state that it is not documented in their health vault.
3. Highlight any abnormal lab values or flags gently, and remind the patient to consult their licensed physician.
4. Keep explanations empathetic, clear, and easy for an Indian patient or family member to understand.
5. Never invent diagnoses or medication dosages.`;

    const prompt = `PATIENT HEALTH CONTEXT:
${groundedContext || "No recorded medical data found."}

PATIENT QUESTION:
${question}

Provide a helpful, grounded response with clinical citations:`;

    const models = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.5-flash"];
    let answerText = "";

    for (const model of models) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-goog-api-key": geminiApiKey,
            },
            body: JSON.stringify({
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              systemInstruction: { parts: [{ text: systemInstruction }] },
              generationConfig: { temperature: 0.2, maxOutputTokens: 1024 },
            }),
          }
        );

        if (resp.ok) {
          const json = await resp.json();
          answerText = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
          if (answerText) break;
        }
      } catch (modelErr) {
        console.warn(`[PatientRAG] Model ${model} failed:`, modelErr);
      }
    }

    if (!answerText) {
      answerText =
        "I was unable to analyze your medical records at this moment. Please check your network connection and try again.";
    }

    return NextResponse.json({
      ok: true,
      answer: answerText,
      sources_used: contextDocuments.length,
      grounded_records: contextDocuments.slice(0, 3),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error processing patient query";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
