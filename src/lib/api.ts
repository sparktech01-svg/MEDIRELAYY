import { createClient } from "@/utils/supabase/client";
import type {
  Patient,
  Hospital,
  Consultation,
  Prescription,
  LabReport,
  ImagingReport,
  Appointment,
  MedicineReminder,
  Notification,
  TimelineEntry,
} from "@/types";

const supabase = createClient();

// ===== Patient queries =====
export async function fetchPatientByMediRelayId(mri: string): Promise<Patient | null> {
  const { data, error } = await supabase
    .from("patients")
    .select("*")
    .eq("medi_relay_id", mri)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Patient | null;
}

export async function fetchPatientByEmail(email: string): Promise<Patient | null> {
  const { data, error } = await supabase
    .from("patients")
    .select("*")
    .eq("email", email)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Patient | null;
}

export async function fetchConsultations(mri: string): Promise<Consultation[]> {
  const { data, error } = await supabase
    .from("consultations")
    .select("*")
    .eq("medi_relay_id", mri)
    .order("consultation_date", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Consultation[]) || [];
}

export async function fetchPrescriptions(mri: string): Promise<Prescription[]> {
  const { data, error } = await supabase
    .from("prescriptions")
    .select("*, prescription_medicines(*)")
    .eq("medi_relay_id", mri)
    .order("prescription_date", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as Prescription[]) || [];
}

export async function fetchLabReports(mri: string): Promise<LabReport[]> {
  const { data, error } = await supabase
    .from("lab_reports")
    .select("*, lab_report_parameters(*)")
    .eq("medi_relay_id", mri)
    .eq("confirmed", true)
    .order("report_date", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as LabReport[]) || [];
}

export async function fetchImagingReports(mri: string): Promise<ImagingReport[]> {
  const { data, error } = await supabase
    .from("imaging_reports")
    .select("*")
    .eq("medi_relay_id", mri)
    .order("imaging_date", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as ImagingReport[]) || [];
}

export async function fetchAppointments(mri: string): Promise<Appointment[]> {
  const { data, error } = await supabase
    .from("appointments")
    .select("*")
    .eq("medi_relay_id", mri)
    .order("appointment_date", { ascending: true });
  if (error) throw new Error(error.message);
  return (data as Appointment[]) || [];
}

export async function fetchReminders(mri: string): Promise<MedicineReminder[]> {
  const { data, error } = await supabase
    .from("medicine_reminders")
    .select("*")
    .eq("medi_relay_id", mri)
    .order("scheduled_time", { ascending: true });
  if (error) throw new Error(error.message);
  return (data as MedicineReminder[]) || [];
}

export async function fetchNotifications(mri: string): Promise<Notification[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select("*")
    .eq("medi_relay_id", mri)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return ((data as Notification[]) || []).filter((n) => n.target_role !== "hospital");
}

export async function fetchTimeline(mri: string): Promise<TimelineEntry[]> {
  const { data, error } = await supabase
    .from("patient_timeline")
    .select("*")
    .eq("medi_relay_id", mri)
    .order("event_date", { ascending: false });
  if (error) throw new Error(error.message);
  return (data as TimelineEntry[]) || [];
}

export async function markNotificationRead(id: string) {
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function markAllNotificationsRead(mri: string) {
  const { error } = await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("medi_relay_id", mri);
  if (error) throw new Error(error.message);
}

export async function respondToReminder(
  reminderId: string,
  patientId: string,
  scheduledTime: string,
  response: string
) {
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase.from("reminder_responses").insert({
    reminder_id: reminderId,
    patient_id: patientId,
    response_date: today,
    scheduled_time: scheduledTime,
    response,
  });
  if (error) throw new Error(error.message);
}

export async function updatePatientProfile(
  patientId: string,
  fields: Partial<Patient>
) {
  const { error } = await supabase
    .from("patients")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", patientId);
  if (error) throw new Error(error.message);
}

// ===== Hospital queries =====
export async function fetchHospital(hospitalId: string): Promise<Hospital | null> {
  const { data, error } = await supabase
    .from("hospitals")
    .select("*")
    .eq("hospital_id", hospitalId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Hospital | null;
}

export async function fetchDoctors(hospitalId: string) {
  const { data, error } = await supabase
    .from("doctors")
    .select("*")
    .eq("hospital_id", hospitalId)
    .order("name", { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function searchPatientByMR(mri: string): Promise<Patient | null> {
  const { data, error } = await supabase
    .from("patients")
    .select("*")
    .ilike("medi_relay_id", mri.trim())
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as Patient | null;
}

// ===== Hospital clinical writes =====
export async function addConsultation(input: {
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  doctor_id: string;
  doctor_name: string;
  consultation_date: string;
  symptoms: string;
  diagnosis: string;
  observations: string;
  treatment_advice: string;
  follow_up_recommendation: string;
  next_appointment_date: string | null;
}) {
  const { data, error } = await supabase
    .from("consultations")
    .insert(input)
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  await supabase.from("patient_timeline").insert({
    patient_id: input.patient_id,
    medi_relay_id: input.medi_relay_id,
    event_date: input.consultation_date,
    event_type: "consultation",
    hospital_id: input.hospital_id,
    title: `Consultation — ${input.diagnosis || "New consultation"}`,
    description: `${input.doctor_name}: ${input.symptoms || "No symptoms recorded"}`,
    record_id: data.id,
  });

  await supabase.from("notifications").insert({
    patient_id: input.patient_id,
    medi_relay_id: input.medi_relay_id,
    category: "medical_record",
    title: "New consultation added",
    body: `${input.doctor_name} recorded a consultation: ${input.diagnosis || "Details available in your records"}`,
    is_urgent: false,
    is_read: false,
  });

  return data;
}

export async function addPrescriptionWithMedicines(input: {
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  doctor_id: string;
  doctor_name: string;
  prescription_date: string;
  notes: string;
  document_url: string | null;
  medicines: Array<{
    medicine_name: string;
    dosage: string;
    frequency: string;
    morning: boolean;
    afternoon: boolean;
    night: boolean;
    food_instruction: string;
    duration: string;
    start_date: string;
    end_date: string;
    instructions: string;
  }>;
}) {
  const { data: presc, error: prescErr } = await supabase
    .from("prescriptions")
    .insert({
      patient_id: input.patient_id,
      medi_relay_id: input.medi_relay_id,
      hospital_id: input.hospital_id,
      doctor_id: input.doctor_id,
      doctor_name: input.doctor_name,
      prescription_date: input.prescription_date,
      notes: input.notes,
      document_url: input.document_url,
    })
    .select("id")
    .single();
  if (prescErr) throw new Error(prescErr.message);

  const medicinesToInsert = input.medicines.map((m) => ({
    prescription_id: presc.id,
    ...m,
  }));
  const { error: medErr } = await supabase
    .from("prescription_medicines")
    .insert(medicinesToInsert);
  if (medErr) throw new Error(medErr.message);

  // Auto-generate reminders
  for (const m of input.medicines) {
    const slots = [
      { active: m.morning, time: "08:00", label: "Morning" },
      { active: m.afternoon, time: "13:00", label: "Afternoon" },
      { active: m.night, time: "20:00", label: "Night" },
    ];
    for (const s of slots) {
      if (s.active) {
        await supabase.from("medicine_reminders").insert({
          patient_id: input.patient_id,
          medi_relay_id: input.medi_relay_id,
          prescription_id: presc.id,
          medicine_name: m.medicine_name,
          dosage: m.dosage,
          scheduled_time: s.time,
          food_instruction: m.food_instruction,
          start_date: m.start_date,
          end_date: m.end_date,
          schedule_label: s.label,
          status: "active",
        });
      }
    }
  }

  await supabase.from("patient_timeline").insert({
    patient_id: input.patient_id,
    medi_relay_id: input.medi_relay_id,
    event_date: input.prescription_date,
    event_type: "prescription",
    hospital_id: input.hospital_id,
    title: `Prescription — ${input.medicines.map((m) => m.medicine_name).join(", ")}`,
    description: `Prescribed by ${input.doctor_name}`,
    record_id: presc.id,
  });

  await supabase.from("notifications").insert({
    patient_id: input.patient_id,
    medi_relay_id: input.medi_relay_id,
    category: "prescription",
    title: "New prescription available",
    body: `Prescription added by ${input.doctor_name}. Medicine reminders generated.`,
    is_urgent: false,
    is_read: false,
  });

  return presc;
}

export async function uploadLabReport(input: {
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  hospital_name: string;
  verified_by: string;
  test_name: string;
  laboratory_name: string;
  report_date: string;
  observations: string;
  document_url: string;
  ai_extracted: Record<string, unknown>;
  parameters: Array<{
    parameter_name: string;
    measured_value: string;
    unit: string;
    reference_range: string;
    abnormal_flag: string;
  }>;
}) {
  const { data, error } = await supabase
    .from("lab_reports")
    .insert({
      patient_id: input.patient_id,
      medi_relay_id: input.medi_relay_id,
      hospital_id: input.hospital_id,
      test_name: input.test_name,
      laboratory_name: input.laboratory_name,
      report_date: input.report_date,
      observations: input.observations,
      document_url: input.document_url,
      ai_extracted: input.ai_extracted,
      confirmed: true,
      verified_at: new Date().toISOString(),
      verified_by: input.verified_by,
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  if (input.parameters.length > 0) {
    const params = input.parameters.map((p) => ({
      lab_report_id: data.id,
      ...p,
    }));
    await supabase.from("lab_report_parameters").insert(params);
  }

  await supabase.from("patient_timeline").insert({
    patient_id: input.patient_id,
    medi_relay_id: input.medi_relay_id,
    event_date: input.report_date,
    event_type: "lab_report",
    hospital_id: input.hospital_id,
    title: `Lab Report — ${input.test_name}`,
    description: input.observations || input.laboratory_name || "",
    record_id: data.id,
  });

  await supabase.from("notifications").insert({
    patient_id: input.patient_id,
    medi_relay_id: input.medi_relay_id,
    category: "lab_report",
    title: "New verified lab report available",
    body: `${input.test_name || "A lab report"} from ${input.hospital_name} is in your Labs.`,
    is_urgent: false,
    is_read: false,
  });

  return data;
}

export async function uploadImagingReport(input: {
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  imaging_type: string;
  imaging_date: string;
  radiologist_name: string;
  report_text: string;
  document_url: string | null;
}) {
  const { data, error } = await supabase
    .from("imaging_reports")
    .insert(input)
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  await supabase.from("patient_timeline").insert({
    patient_id: input.patient_id,
    medi_relay_id: input.medi_relay_id,
    event_date: input.imaging_date,
    event_type: "imaging_report",
    hospital_id: input.hospital_id,
    title: `Imaging — ${input.imaging_type}`,
    description: input.report_text || "",
    record_id: data.id,
  });

  return data;
}

export async function addAppointment(input: {
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  doctor_id: string;
  doctor_name: string;
  appointment_date: string;
  appointment_time: string;
  purpose: string;
  instructions: string;
}) {
  const { data, error } = await supabase
    .from("appointments")
    .insert({ ...input, status: "scheduled" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  await supabase.from("patient_timeline").insert({
    patient_id: input.patient_id,
    medi_relay_id: input.medi_relay_id,
    event_date: input.appointment_date,
    event_type: "appointment",
    hospital_id: input.hospital_id,
    title: `Appointment — ${input.purpose}`,
    description: `${input.doctor_name} at ${input.appointment_time}`,
    record_id: data.id,
  });

  return data;
}

export async function updateAppointmentStatus(id: string, status: string) {
  const { error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function uploadDocument(
  file: File,
  mri: string,
  kind: string
): Promise<string> {
  const ext = file.name.split(".").pop();
  const path = `${mri}/${kind}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
  const { error } = await supabase.storage.from("medical-documents").upload(path, file);
  if (error) throw new Error(error.message);
  return path;
}

export async function getDocumentUrl(path: string): Promise<string> {
  const clean = String(path || "").trim();
  if (!clean || clean === "lab-report-manual.pdf") {
    throw new Error("No uploaded document file attached.");
  }
  if (clean.startsWith("http://") || clean.startsWith("https://") || clean.startsWith("/")) {
    return clean;
  }

  const { data, error } = await supabase.storage
    .from("medical-documents")
    .createSignedUrl(clean, 3600);

  if (!error && data?.signedUrl) {
    return data.signedUrl;
  }

  // Fallback to public URL since medical-documents bucket is public
  const { data: pub } = supabase.storage.from("medical-documents").getPublicUrl(clean);
  if (pub?.publicUrl) {
    return pub.publicUrl;
  }

  throw new Error(error?.message || "Unable to resolve document URL.");
}

// ===== Utility functions =====
export function calculateAge(dob: string | null): string {
  if (!dob) return "—";
  const birth = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
  return String(age);
}

export function formatDate(d: string | null): string {
  if (!d) return "—";
  const date = new Date(d);
  if (isNaN(date.getTime())) return d;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(d: string | null): string {
  if (!d) return "—";
  const date = new Date(d);
  if (isNaN(date.getTime())) return d;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function initials(name: string): string {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export interface ServerLogEntry {
  level: "log" | "warn" | "error";
  msg: string;
}

/** Replay server-side API diagnostics in the browser DevTools console. */
export function replayServerLogs(logs?: ServerLogEntry[]) {
  if (!logs?.length) return;
  for (const entry of logs) {
    console[entry.level](entry.msg);
  }
}
