/**
 * MediRelay HMS Payload & Connector Type Definitions.
 *
 * NOTE: The actual HMS patient records and API integration keys are NOT stored
 * in application code. They are stored in Supabase tables:
 *   - `hms_demo_dataset` (HMS patients & clinical records)
 *   - `hms_api_integrations_dataset` (HMS API endpoints & keys)
 * See: supabase/migrations/20261206_supabase_hms_and_api_integration_datasets.sql
 */

export const DEMO_HMS_ENDPOINT_PATH = "/api/demo-hms/records";

export interface DemoHmsConnectorConfig {
  source_code: string;
  source_name: string;
  integration_type: string;
  schema_version: string;
  endpoint_path: string;
  api_key: string;
  description?: string | null;
}

export interface DemoHmsPatientPayload {
  medi_relay_id: string;
  full_name: string;
  date_of_birth: string;
  gender: "Male" | "Female" | "Other";
  mobile_number: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pin_code: string;
  blood_group: string;
  emergency_contact_name: string;
  emergency_contact_relation: string;
  emergency_contact_number: string;
  emergency_info: string;
  known_allergies: string;
  consultations: Array<{
    doctor_name: string;
    consultation_date: string;
    symptoms: string;
    diagnosis: string;
    observations: string;
    treatment_advice: string;
    follow_up_recommendation: string;
    next_appointment_date?: string;
  }>;
  lab_reports: Array<{
    test_name: string;
    laboratory_name: string;
    report_date: string;
    observations: string;
    verified_by: string;
    parameters: Array<{
      parameter_name: string;
      measured_value: string;
      unit: string;
      reference_range: string;
      abnormal_flag: "normal" | "high" | "low";
    }>;
  }>;
  prescriptions: Array<{
    doctor_name: string;
    prescription_date: string;
    notes: string;
    medicines: Array<{
      medicine_name: string;
      dosage: string;
      frequency: string;
      morning: boolean;
      afternoon: boolean;
      night: boolean;
      food_instruction: string;
      duration: string;
      instructions: string;
    }>;
  }>;
  imaging_reports: Array<{
    imaging_type: string;
    imaging_date: string;
    radiologist_name: string;
    report_text: string;
  }>;
}
