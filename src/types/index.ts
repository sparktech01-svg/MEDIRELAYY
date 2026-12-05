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
  hospital_id?: string | null;
  target_role?: "patient" | "hospital" | string | null;
  admission_id?: string | null;
  conversation_id?: string | null;
  bill_id?: string | null;
  opd_registration_id?: string | null;
  category: string;
  title: string;
  body: string | null;
  is_urgent: boolean;
  is_read: boolean;
  created_at: string;
}

export interface PatientAdmission {
  id: string;
  admission_code: string;
  patient_id: string;
  medi_relay_id: string;
  patient_name?: string;
  hospital_id: string;
  hospital_name?: string;
  admission_date: string;
  expected_discharge_date: string | null;
  actual_discharge_date: string | null;
  status: "admitted" | "discharged";
  admission_notes: string | null;
  admitted_by_staff: string | null;
  discharged_at?: string | null;
  created_at: string;
}

export interface AdmissionConversationSummary {
  conversation_id: string;
  conversation_status: "active" | "closed";
  activated_at: string;
  closed_at: string | null;
  last_message_at: string;
  admission_id: string;
  admission_code: string;
  patient_id: string;
  medi_relay_id: string;
  patient_name: string;
  patient_gender?: string | null;
  patient_blood_group?: string | null;
  hospital_id: string;
  hospital_name: string;
  admission_date: string;
  expected_discharge_date: string | null;
  actual_discharge_date: string | null;
  admission_status: "admitted" | "discharged";
  admission_notes: string | null;
  admitted_by_staff: string | null;
  unread_count: number;
  last_message_preview?: string | null;
  last_message_sender_role?: "patient" | "hospital" | null;
}

export interface AdmissionChatMessage {
  id: string;
  conversation_id: string;
  admission_id: string;
  sender_role: "patient" | "hospital";
  sender_id: string;
  sender_name: string;
  message_text: string;
  read_at: string | null;
  created_at: string;
}

export type BillCategory =
  | "Consultation"
  | "Treatment"
  | "Pharmacy/Medicines"
  | "Laboratory"
  | "Other medical services";

export type BillPaymentStatus = "Paid" | "Unpaid" | "Partially Paid";

export interface MedicalBillItem {
  id: string;
  bill_id: string;
  description: string;
  quantity: number;
  unit_price: number;
  line_total: number;
}

export interface MedicalBillAttachment {
  id: string;
  bill_id: string;
  file_name: string;
  file_path: string;
  mime_type: string;
  file_size: number;
  uploaded_by_staff?: string | null;
  created_at: string;
}

export interface MedicalBillPayment {
  id: string;
  bill_id: string;
  amount_recorded: number;
  payment_status: BillPaymentStatus;
  payment_date: string | null;
  payment_reference?: string | null;
  notes?: string | null;
  recorded_by_staff?: string | null;
  created_at: string;
}

export interface MedicalBill {
  id: string;
  bill_number: string;
  patient_id: string;
  medi_relay_id: string;
  patient_name: string;
  hospital_id: string;
  hospital_name: string;
  bill_date: string;
  bill_category: BillCategory;
  subtotal: number;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  payment_status: BillPaymentStatus;
  payment_date: string | null;
  notes: string | null;
  created_by_staff: string | null;
  created_at: string;
  updated_at: string;
  items: MedicalBillItem[];
  attachments: MedicalBillAttachment[];
  payments: MedicalBillPayment[];
}

export type OpdQueueStatus =
  | "Waiting"
  | "In Consultation"
  | "Completed"
  | "Cancelled"
  | "Missed";

export type OpdPriorityType = "normal" | "emergency";

export type DoctorAvailabilityStatus =
  | "available"
  | "on_break"
  | "unavailable"
  | "in_emergency";

export interface HospitalDepartment {
  id: string;
  hospital_id: string;
  name: string;
  default_avg_minutes: number;
}

export interface OpdDoctorOption {
  id: string;
  hospital_id: string;
  department_id: string | null;
  name: string;
  specialization: string | null;
  availability_status: DoctorAvailabilityStatus;
  break_duration_minutes: number;
  manual_delay_minutes: number;
  status_note: string | null;
}

export interface OpdRegistration {
  id: string;
  hospital_id: string;
  hospital_name?: string;
  department_id: string;
  department_name: string;
  doctor_id: string;
  doctor_name: string;
  doctor_availability_status?: DoctorAvailabilityStatus;
  doctor_status_note?: string | null;
  patient_id: string;
  medi_relay_id: string;
  patient_name?: string;
  queue_date: string;
  token_seq?: number;
  token_number: string;
  priority_type: OpdPriorityType;
  queue_status: OpdQueueStatus;
  chief_complaint: string | null;
  registered_at: string;
  consultation_started_at: string | null;
  consultation_completed_at: string | null;
  actual_duration_minutes: number | null;
  predicted_wait_minutes: number;
  estimated_consultation_at: string;
  patients_ahead_count: number;
  updated_at?: string;
}

export interface DoctorQueueSummaryStat {
  doctor_id: string;
  department_id: string | null;
  default_avg_minutes: number;
  doctor_completed_count: number;
  doctor_avg_minutes: number | null;
  department_avg_minutes: number | null;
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
