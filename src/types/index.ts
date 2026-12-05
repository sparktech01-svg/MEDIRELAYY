export interface Patient {
  id: string;
  medi_relay_id: string;
  auth_user_id?: string | null;
  full_name: string;
  date_of_birth: string | null;
  gender: string | null;
  mobile_number: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pin_code: string | null;
  blood_group: string | null;
  emergency_contact_name: string | null;
  emergency_contact_relation: string | null;
  emergency_contact_number: string | null;
  emergency_info: string | null;
  known_allergies: string | null;
  demo_internal_ref?: string | null;
  demo_aadhaar_masked?: string | null;
  aadhaar_verified?: boolean;
  verification_method?: string | null;
  verified_at?: string | null;
  registration_date: string | null;
  account_status: string | null;
}

export interface SimulatedAadhaarRecord {
  id?: string;
  internal_patient_ref: string;
  masked_aadhaar: string;
  full_name: string;
  date_of_birth: string;
  gender: "Male" | "Female" | "Other" | string;
  address: string;
  phone_number?: string | null;
  city?: string | null;
  state?: string | null;
  pin_code?: string | null;
}

export interface Hospital {
  id: string;
  hospital_id: string;
  name: string;
  address: string | null;
  city: string | null;
  state: string | null;
  pin_code: string | null;
  phone: string | null;
  email: string | null;
  staff_name?: string | null;
}

export interface Doctor {
  id: string;
  hospital_id: string;
  name: string;
  specialization: string | null;
  registration_number: string | null;
  phone: string | null;
  email: string | null;
}

export interface Consultation {
  id: string;
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  doctor_id: string | null;
  doctor_name: string | null;
  consultation_date: string;
  symptoms: string | null;
  diagnosis: string | null;
  observations: string | null;
  treatment_advice: string | null;
  follow_up_recommendation: string | null;
  next_appointment_date: string | null;
  created_at: string;
}

export interface PrescriptionMedicine {
  id: string;
  prescription_id: string;
  medicine_name: string;
  dosage: string | null;
  frequency: string | null;
  morning: boolean;
  afternoon: boolean;
  night: boolean;
  food_instruction: string | null;
  duration: string | null;
  start_date: string | null;
  end_date: string | null;
  instructions: string | null;
}

export interface Prescription {
  id: string;
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  doctor_id: string | null;
  doctor_name: string | null;
  prescription_date: string;
  document_url: string | null;
  notes: string | null;
  prescription_medicines: PrescriptionMedicine[];
  created_at: string;
}

export interface LabReportParameter {
  id: string;
  lab_report_id: string;
  parameter_name: string | null;
  measured_value: string | null;
  unit: string | null;
  reference_range: string | null;
  abnormal_flag: string | null;
}

export interface LabReport {
  id: string;
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  test_name: string | null;
  laboratory_name: string | null;
  report_date: string | null;
  observations: string | null;
  document_url: string | null;
  ai_extracted: Record<string, unknown> | null;
  confirmed: boolean;
  verified_at: string | null;
  verified_by: string | null;
  lab_report_parameters: LabReportParameter[];
  created_at: string;
}

export interface ImagingReport {
  id: string;
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  imaging_type: string | null;
  imaging_date: string | null;
  radiologist_name: string | null;
  report_text: string | null;
  document_url: string | null;
  created_at: string;
}

export interface Appointment {
  id: string;
  patient_id: string;
  medi_relay_id: string;
  hospital_id: string;
  doctor_id: string | null;
  doctor_name: string | null;
  appointment_date: string;
  appointment_time: string | null;
  purpose: string | null;
  instructions: string | null;
  status: string | null;
  created_at: string;
}

export interface MedicineReminder {
  id: string;
  patient_id: string;
  medi_relay_id: string;
  prescription_id: string | null;
  medicine_name: string;
  dosage: string | null;
  scheduled_time: string;
  food_instruction: string | null;
  start_date: string;
  end_date: string | null;
  schedule_label: string | null;
  status: string | null;
  created_at: string;
}

export interface ReminderResponse {
  id: string;
  reminder_id: string;
  patient_id: string;
  response_date: string;
  scheduled_time: string | null;
  response: string | null;
  created_at: string;
}

export interface Notification {
  id: string;
  patient_id: string | null;
  medi_relay_id: string | null;
  category: string;
  title: string;
  body: string | null;
  is_urgent: boolean;
  is_read: boolean;
  created_at: string;
}

export interface TimelineEntry {
  id: string;
  patient_id: string;
  medi_relay_id: string;
  event_date: string;
  event_type: string;
  hospital_id: string | null;
  title: string;
  description: string | null;
  created_at: string;
}

export interface MedicalHandoffReport {
  id: string;
  patient_id: string;
  medi_relay_id: string;
  summary: Record<string, unknown> | null;
  summary_text: string | null;
  missing_info: string[] | null;
  generated_at: string;
  created_at: string;
}

export interface ExtractedParameter {
  parameter_name: string | null;
  measured_value: string | null;
  unit: string | null;
  reference_range: string | null;
  abnormal_flag: string | null;
  confidence: "high" | "medium" | "low";
}

export interface ExtractionResult {
  patient_name: string | null;
  patient_identifier: string | null;
  laboratory_name: string | null;
  test_name: string | null;
  report_date: string | null;
  parameters: ExtractedParameter[];
  observations: string | null;
  uncertain_fields: string[];
}
