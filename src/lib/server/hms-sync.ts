import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEMO_HMS_ENDPOINT_PATH,
  type DemoHmsPatientPayload,
} from "@/lib/data/demo-hms-dataset";

export function maskApiKey(key: string | null | undefined): string | null {
  const trimmed = String(key || "").trim();
  if (!trimmed) return null;
  if (trimmed.length <= 8) return "****" + trimmed.slice(-2);
  return `${trimmed.slice(0, 6)}••••${trimmed.slice(-4)}`;
}

export interface HmsSyncResult {
  sourceSystem: string;
  importedPatientsCount: number;
  syncedRecordsCount: number;
  syncedPatientIds: string[];
}

export async function fetchAndSyncFromHmsEndpoint(params: {
  supabase: SupabaseClient;
  hospitalId: string;
  endpointUrl: string;
  apiKey?: string | null;
  origin: string;
}): Promise<HmsSyncResult> {
  const { supabase, hospitalId, endpointUrl, apiKey, origin } = params;

  const trimmedUrl = endpointUrl.trim();
  let resolvedUrl: URL;
  try {
    resolvedUrl = trimmedUrl.startsWith("/")
      ? new URL(trimmedUrl, origin)
      : new URL(trimmedUrl);
    if (resolvedUrl.protocol !== "https:" && resolvedUrl.protocol !== "http:") {
      throw new Error("Invalid protocol");
    }
  } catch {
    throw new Error("Please enter a valid HTTP/HTTPS endpoint URL (or /api/demo-hms/records).");
  }

  let payload: { source_system?: string; patients?: DemoHmsPatientPayload[]; error?: string };

  // Fast internal path if targeting built-in Supabase-backed Demo HMS endpoint, still strictly enforcing API key
  if (resolvedUrl.pathname === DEMO_HMS_ENDPOINT_PATH) {
    const trimmedKey = apiKey?.trim() || "";
    if (!trimmedKey) {
      throw new Error("401 Unauthorized from HMS Endpoint: Missing Demo HMS API Key.");
    }

    const { data: rpcData, error: rpcErr } = await supabase.rpc("fetch_hms_dataset_by_api_key", {
      p_api_key: trimmedKey,
      p_medi_relay_id: null,
    });

    if (rpcErr) {
      const migrationMissing =
        rpcErr.code === "PGRST202" ||
        rpcErr.code === "42883" ||
        rpcErr.message?.includes("fetch_hms_dataset_by_api_key");
      throw new Error(
        migrationMissing
          ? "Run supabase/migrations/20261206_supabase_hms_and_api_integration_datasets.sql in Supabase SQL Editor first."
          : rpcErr.message
      );
    }

    const rpc = (rpcData || {}) as {
      ok?: boolean;
      unauthorized?: boolean;
      error?: string;
      source_system?: string;
      patients?: DemoHmsPatientPayload[];
    };

    if (!rpc.ok) {
      throw new Error(
        rpc.error || "401 Unauthorized from HMS Endpoint: Invalid or inactive Demo HMS API Key."
      );
    }

    payload = {
      source_system: rpc.source_system,
      patients: rpc.patients,
    };
  } else {
    const headers: Record<string, string> = {
      Accept: "application/json",
    };
    if (apiKey?.trim()) {
      headers["x-hms-api-key"] = apiKey.trim();
      headers["Authorization"] = `Bearer ${apiKey.trim()}`;
    }

    const resp = await fetch(resolvedUrl.toString(), {
      method: "GET",
      headers,
      cache: "no-store",
    });

    if (!resp.ok) {
      const errBody = await resp.json().catch(() => ({}));
      throw new Error(
        errBody?.error || `HMS Endpoint returned HTTP ${resp.status} ${resp.statusText}`
      );
    }

    payload = await resp.json();
  }

  const patients = Array.isArray(payload.patients) ? payload.patients : [];
  if (patients.length === 0) {
    throw new Error("HMS Endpoint responded successfully, but returned 0 patient records.");
  }

  let syncedRecordsCount = 0;
  const syncedPatientIds: string[] = [];

  for (const p of patients) {
    if (!p.medi_relay_id || !p.full_name) continue;
    const mri = p.medi_relay_id.trim().toUpperCase();
    syncedPatientIds.push(mri);

    // 1. Upsert/find patient by medi_relay_id
    let { data: existingPatient } = await supabase
      .from("patients")
      .select("id")
      .eq("medi_relay_id", mri)
      .maybeSingle();

    if (!existingPatient) {
      const { data: insertedPatient, error: pErr } = await supabase
        .from("patients")
        .insert({
          medi_relay_id: mri,
          full_name: p.full_name,
          date_of_birth: p.date_of_birth || null,
          gender: p.gender || "Other",
          mobile_number: p.mobile_number || null,
          email: p.email || `${mri.toLowerCase()}@synced.hms`,
          address: p.address || null,
          city: p.city || null,
          state: p.state || null,
          pin_code: p.pin_code || null,
          blood_group: p.blood_group || null,
          emergency_contact_name: p.emergency_contact_name || null,
          emergency_contact_relation: p.emergency_contact_relation || null,
          emergency_contact_number: p.emergency_contact_number || null,
          emergency_info: p.emergency_info || null,
          known_allergies: p.known_allergies || "None",
        })
        .select("id")
        .single();

      if (pErr || !insertedPatient) {
        console.warn(`[HMS Sync] Could not insert patient ${mri}:`, pErr?.message);
        continue;
      }
      existingPatient = insertedPatient;
    }

    const patientId = existingPatient.id;

    // 2. Sync Consultations (idempotent by date + diagnosis)
    for (const c of p.consultations || []) {
      const { data: dupC } = await supabase
        .from("consultations")
        .select("id")
        .eq("patient_id", patientId)
        .eq("hospital_id", hospitalId)
        .eq("consultation_date", c.consultation_date)
        .eq("diagnosis", c.diagnosis)
        .maybeSingle();

      if (!dupC) {
        const { data: newC } = await supabase
          .from("consultations")
          .insert({
            patient_id: patientId,
            medi_relay_id: mri,
            hospital_id: hospitalId,
            doctor_name: c.doctor_name,
            consultation_date: c.consultation_date,
            symptoms: c.symptoms,
            diagnosis: c.diagnosis,
            observations: c.observations,
            treatment_advice: c.treatment_advice,
            follow_up_recommendation: c.follow_up_recommendation,
            next_appointment_date: c.next_appointment_date || null,
          })
          .select("id")
          .single();

        if (newC) {
          syncedRecordsCount += 1;
          await supabase.from("patient_timeline").insert({
            patient_id: patientId,
            medi_relay_id: mri,
            event_date: c.consultation_date,
            event_type: "consultation",
            hospital_id: hospitalId,
            title: `Synced Consultation: ${c.diagnosis}`,
            description: `${c.doctor_name} • ${c.treatment_advice}`,
            record_id: newC.id,
          });
        }
      } else {
        syncedRecordsCount += 1;
      }
    }

    // 3. Sync Lab Reports & Parameters
    for (const l of p.lab_reports || []) {
      const { data: dupL } = await supabase
        .from("lab_reports")
        .select("id")
        .eq("patient_id", patientId)
        .eq("hospital_id", hospitalId)
        .eq("report_date", l.report_date)
        .eq("test_name", l.test_name)
        .maybeSingle();

      if (!dupL) {
        const { data: newL } = await supabase
          .from("lab_reports")
          .insert({
            patient_id: patientId,
            medi_relay_id: mri,
            hospital_id: hospitalId,
            test_name: l.test_name,
            laboratory_name: l.laboratory_name,
            report_date: l.report_date,
            observations: l.observations,
            verified_by: l.verified_by,
            confirmed: true,
          })
          .select("id")
          .single();

        if (newL) {
          syncedRecordsCount += 1;
          if (l.parameters?.length > 0) {
            await supabase.from("lab_report_parameters").insert(
              l.parameters.map((param) => ({
                lab_report_id: newL.id,
                parameter_name: param.parameter_name,
                measured_value: param.measured_value,
                unit: param.unit,
                reference_range: param.reference_range,
                abnormal_flag: param.abnormal_flag,
              }))
            );
          }

          await supabase.from("patient_timeline").insert({
            patient_id: patientId,
            medi_relay_id: mri,
            event_date: l.report_date,
            event_type: "lab_report",
            hospital_id: hospitalId,
            title: `Synced Lab: ${l.test_name}`,
            description: l.observations,
            record_id: newL.id,
          });
        }
      } else {
        syncedRecordsCount += 1;
      }
    }

    // 4. Sync Prescriptions & Medicines
    for (const rx of p.prescriptions || []) {
      const { data: dupRx } = await supabase
        .from("prescriptions")
        .select("id")
        .eq("patient_id", patientId)
        .eq("hospital_id", hospitalId)
        .eq("prescription_date", rx.prescription_date)
        .eq("doctor_name", rx.doctor_name)
        .maybeSingle();

      if (!dupRx) {
        const { data: newRx } = await supabase
          .from("prescriptions")
          .insert({
            patient_id: patientId,
            medi_relay_id: mri,
            hospital_id: hospitalId,
            doctor_name: rx.doctor_name,
            prescription_date: rx.prescription_date,
            notes: rx.notes,
          })
          .select("id")
          .single();

        if (newRx) {
          syncedRecordsCount += 1;
          if (rx.medicines?.length > 0) {
            await supabase.from("prescription_medicines").insert(
              rx.medicines.map((m) => ({
                prescription_id: newRx.id,
                medicine_name: m.medicine_name,
                dosage: m.dosage,
                frequency: m.frequency,
                morning: m.morning,
                afternoon: m.afternoon,
                night: m.night,
                food_instruction: m.food_instruction,
                duration: m.duration,
                instructions: m.instructions,
              }))
            );
          }
        }
      } else {
        syncedRecordsCount += 1;
      }
    }

    // 5. Sync Imaging Reports
    for (const img of p.imaging_reports || []) {
      const { data: dupImg } = await supabase
        .from("imaging_reports")
        .select("id")
        .eq("patient_id", patientId)
        .eq("hospital_id", hospitalId)
        .eq("imaging_date", img.imaging_date)
        .eq("imaging_type", img.imaging_type)
        .maybeSingle();

      if (!dupImg) {
        const { data: newImg } = await supabase
          .from("imaging_reports")
          .insert({
            patient_id: patientId,
            medi_relay_id: mri,
            hospital_id: hospitalId,
            imaging_type: img.imaging_type,
            imaging_date: img.imaging_date,
            radiologist_name: img.radiologist_name,
            report_text: img.report_text,
          })
          .select("id")
          .single();

        if (newImg) {
          syncedRecordsCount += 1;
          await supabase.from("patient_timeline").insert({
            patient_id: patientId,
            medi_relay_id: mri,
            event_date: img.imaging_date,
            event_type: "imaging_report",
            hospital_id: hospitalId,
            title: `Synced Imaging: ${img.imaging_type}`,
            description: img.report_text,
            record_id: newImg.id,
          });
        }
      } else {
        syncedRecordsCount += 1;
      }
    }
  }

  return {
    sourceSystem: payload.source_system || "External HMS API",
    importedPatientsCount: patients.length,
    syncedRecordsCount,
    syncedPatientIds,
  };
}
