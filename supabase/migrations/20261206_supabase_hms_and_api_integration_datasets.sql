-- ============================================================================
-- MediRelay Migration: Separate HMS Dataset & API Integration Dataset in Supabase
-- Moves all Demo HMS patient clinical records and Demo HMS API connector keys
-- out of application code and into dedicated Supabase tables.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 0. Ensure hospital_integrations table & columns exist (idempotent)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hospital_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  source_name text NOT NULL,
  integration_type text NOT NULL,
  endpoint_url text,
  status text NOT NULL DEFAULT 'configured' CHECK (status IN ('connected', 'configured', 'error')),
  records_synced integer NOT NULL DEFAULT 0,
  last_sync_at timestamptz,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE IF EXISTS hospital_integrations
  ADD COLUMN IF NOT EXISTS api_key text,
  ADD COLUMN IF NOT EXISTS api_key_masked text,
  ADD COLUMN IF NOT EXISTS synced_patient_ids text[] DEFAULT '{}';

ALTER TABLE hospital_integrations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'hospital_integrations'
      AND policyname = 'hospital_integrations_all'
  ) THEN
    CREATE POLICY "hospital_integrations_all"
      ON hospital_integrations
      FOR ALL
      TO anon, authenticated
      USING (true)
      WITH CHECK (true);
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 1. Separate API Integration Dataset Table (External / Demo HMS API Registry)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hms_api_integrations_dataset (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_code text UNIQUE NOT NULL,
  source_name text NOT NULL,
  integration_type text NOT NULL DEFAULT 'REST API Integration',
  schema_version text NOT NULL DEFAULT '2026.1-FHIR-REST',
  endpoint_path text NOT NULL,
  api_key text NOT NULL,
  is_demo boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  description text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE hms_api_integrations_dataset ENABLE ROW LEVEL SECURITY;

INSERT INTO hms_api_integrations_dataset (
  source_code,
  source_name,
  integration_type,
  schema_version,
  endpoint_path,
  api_key,
  is_demo,
  is_active,
  description
)
VALUES (
  'DEMO_HMS_DEFAULT',
  'MediRelay Demo HMS / LIMS Server v2.4',
  'REST API Integration',
  '2026.1-FHIR-REST',
  '/api/demo-hms/records',
  'mr_demo_hms_live_2026_key',
  true,
  true,
  'Default Supabase-backed Hospital Management System demo connector for API integration testing.'
)
ON CONFLICT (source_code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Separate HMS Patient & Clinical Dataset Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hms_demo_dataset (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_code text NOT NULL DEFAULT 'DEMO_HMS_DEFAULT' REFERENCES hms_api_integrations_dataset(source_code) ON DELETE CASCADE,
  medi_relay_id text UNIQUE NOT NULL,
  full_name text NOT NULL,
  date_of_birth date,
  gender text CHECK (gender IN ('Male', 'Female', 'Other')),
  mobile_number text,
  email text,
  address text,
  city text,
  state text,
  pin_code text,
  blood_group text,
  emergency_contact_name text,
  emergency_contact_relation text,
  emergency_contact_number text,
  emergency_info text,
  known_allergies text,
  consultations jsonb NOT NULL DEFAULT '[]'::jsonb,
  lab_reports jsonb NOT NULL DEFAULT '[]'::jsonb,
  prescriptions jsonb NOT NULL DEFAULT '[]'::jsonb,
  imaging_reports jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE hms_demo_dataset ENABLE ROW LEVEL SECURITY;

-- Seed Demo HMS Patient 1: MR-2051
INSERT INTO hms_demo_dataset (
  source_code, medi_relay_id, full_name, date_of_birth, gender, mobile_number,
  email, address, city, state, pin_code, blood_group,
  emergency_contact_name, emergency_contact_relation, emergency_contact_number,
  emergency_info, known_allergies,
  consultations, lab_reports, prescriptions, imaging_reports
)
VALUES (
  'DEMO_HMS_DEFAULT',
  'MR-2051',
  'Meenakshi Sundaram',
  '1982-08-19',
  'Female',
  '9840123456',
  'meenakshi.sundaram@demo.hms',
  '14 Cathedral Road, Gopalapuram',
  'Chennai',
  'Tamil Nadu',
  '600086',
  'B+',
  'Karthik Sundaram',
  'Spouse',
  '9840123457',
  'Type 2 Diabetes Mellitus, Hypothyroidism',
  'Sulfa drugs',
  '[
    {
      "doctor_name": "Dr. Arvind Subramanian",
      "consultation_date": "2026-11-24",
      "symptoms": "Mild fatigue, increased thirst over 2 weeks",
      "diagnosis": "Uncontrolled Type 2 Diabetes Mellitus (HbA1c 7.9%)",
      "observations": "BP 128/82 mmHg, Pulse 76 bpm, BMI 25.4 kg/m2",
      "treatment_advice": "Continue Metformin 500mg BD, add Glimepiride 1mg OD before breakfast, low-GI diet.",
      "follow_up_recommendation": "Repeat HbA1c and Fasting Glucose after 90 days.",
      "next_appointment_date": "2027-02-22"
    }
  ]'::jsonb,
  '[
    {
      "test_name": "Glycated Hemoglobin (HbA1c) & Fasting Blood Sugar",
      "laboratory_name": "Apollo Clinical Diagnostics (Synced HMS)",
      "report_date": "2026-11-23",
      "observations": "Sub-optimal glycemic control; correlation with clinical diet advised.",
      "verified_by": "Dr. Shalini Rao, MD Pathology",
      "parameters": [
        { "parameter_name": "HbA1c", "measured_value": "7.9", "unit": "%", "reference_range": "4.0 - 5.6", "abnormal_flag": "high" },
        { "parameter_name": "Fasting Plasma Glucose", "measured_value": "154", "unit": "mg/dL", "reference_range": "70 - 100", "abnormal_flag": "high" },
        { "parameter_name": "TSH (Thyroid Stimulating Hormone)", "measured_value": "3.1", "unit": "mIU/L", "reference_range": "0.4 - 4.2", "abnormal_flag": "normal" }
      ]
    }
  ]'::jsonb,
  '[
    {
      "doctor_name": "Dr. Arvind Subramanian",
      "prescription_date": "2026-11-24",
      "notes": "Take medications consistently with daily 30-min brisk walk.",
      "medicines": [
        { "medicine_name": "Metformin SR", "dosage": "500 mg", "frequency": "Twice daily", "morning": true, "afternoon": false, "night": true, "food_instruction": "After food", "duration": "90 days", "instructions": "Swallow whole, do not crush" },
        { "medicine_name": "Thyronorm", "dosage": "50 mcg", "frequency": "Once daily", "morning": true, "afternoon": false, "night": false, "food_instruction": "Empty stomach", "duration": "90 days", "instructions": "Take 30 mins before breakfast" }
      ]
    }
  ]'::jsonb,
  '[
    {
      "imaging_type": "Abdominal Ultrasound (USG)",
      "imaging_date": "2026-11-22",
      "radiologist_name": "Dr. Nandini Iyer",
      "report_text": "Grade 1 fatty infiltration of liver. Gallbladder, kidneys, and spleen appear normal."
    }
  ]'::jsonb
)
ON CONFLICT (medi_relay_id) DO NOTHING;

-- Seed Demo HMS Patient 2: MR-2052
INSERT INTO hms_demo_dataset (
  source_code, medi_relay_id, full_name, date_of_birth, gender, mobile_number,
  email, address, city, state, pin_code, blood_group,
  emergency_contact_name, emergency_contact_relation, emergency_contact_number,
  emergency_info, known_allergies,
  consultations, lab_reports, prescriptions, imaging_reports
)
VALUES (
  'DEMO_HMS_DEFAULT',
  'MR-2052',
  'Rohan Deshmukh',
  '1991-04-11',
  'Male',
  '9820456789',
  'rohan.deshmukh@demo.hms',
  '302 Shivaji Nagar, FC Road',
  'Pune',
  'Maharashtra',
  '411004',
  'O+',
  'Sneha Deshmukh',
  'Spouse',
  '9820456780',
  'Mild seasonal asthma, borderline dyslipidemia',
  'Dust mites, Aspirin',
  '[
    {
      "doctor_name": "Dr. Rajesh Kulkarni",
      "consultation_date": "2026-11-28",
      "symptoms": "Annual executive cardiac screening, occasional breathlessness on exertion",
      "diagnosis": "Borderline Hyperlipidemia, Normal Cardiac Stress Profile",
      "observations": "BP 122/78 mmHg, SpO2 99% on room air, ECG normal sinus rhythm",
      "treatment_advice": "Atorvastatin 10mg HS for 60 days, reduce saturated fat intake.",
      "follow_up_recommendation": "Repeat Lipid Profile after 2 months.",
      "next_appointment_date": "2027-01-28"
    }
  ]'::jsonb,
  '[
    {
      "test_name": "Complete Lipid Profile & CBC",
      "laboratory_name": "Sahyadri Reference Lab (Synced HMS)",
      "report_date": "2026-11-27",
      "observations": "LDL Cholesterol mildly elevated; Hemoglobin and WBC within normal limits.",
      "verified_by": "Dr. Amitabh Joshi, MD",
      "parameters": [
        { "parameter_name": "Total Cholesterol", "measured_value": "228", "unit": "mg/dL", "reference_range": "< 200", "abnormal_flag": "high" },
        { "parameter_name": "LDL Cholesterol", "measured_value": "148", "unit": "mg/dL", "reference_range": "< 100", "abnormal_flag": "high" },
        { "parameter_name": "HDL Cholesterol", "measured_value": "46", "unit": "mg/dL", "reference_range": "> 40", "abnormal_flag": "normal" },
        { "parameter_name": "Hemoglobin (Hb)", "measured_value": "14.8", "unit": "g/dL", "reference_range": "13.0 - 17.0", "abnormal_flag": "normal" }
      ]
    }
  ]'::jsonb,
  '[
    {
      "doctor_name": "Dr. Rajesh Kulkarni",
      "prescription_date": "2026-11-28",
      "notes": "Avoid NSAIDs/Aspirin due to documented sensitivity.",
      "medicines": [
        { "medicine_name": "Atorvastatin", "dosage": "10 mg", "frequency": "Once at night", "morning": false, "afternoon": false, "night": true, "food_instruction": "After dinner", "duration": "60 days", "instructions": "Monitor for muscle soreness" }
      ]
    }
  ]'::jsonb,
  '[
    {
      "imaging_type": "Chest X-Ray PA View",
      "imaging_date": "2026-11-27",
      "radiologist_name": "Dr. Kavita Patwardhan",
      "report_text": "Lung fields clear. Cardiothoracic ratio normal. No pleural effusion or consolidation."
    }
  ]'::jsonb
)
ON CONFLICT (medi_relay_id) DO NOTHING;

-- Seed Demo HMS Patient 3: MR-2053
INSERT INTO hms_demo_dataset (
  source_code, medi_relay_id, full_name, date_of_birth, gender, mobile_number,
  email, address, city, state, pin_code, blood_group,
  emergency_contact_name, emergency_contact_relation, emergency_contact_number,
  emergency_info, known_allergies,
  consultations, lab_reports, prescriptions, imaging_reports
)
VALUES (
  'DEMO_HMS_DEFAULT',
  'MR-2053',
  'Fatima Begum',
  '1974-12-03',
  'Female',
  '9849011223',
  'fatima.begum@demo.hms',
  '8-2-293 Banjara Hills, Road No 12',
  'Hyderabad',
  'Telangana',
  '500034',
  'A+',
  'Imran Ali',
  'Son',
  '9849011224',
  'Essential Hypertension, mild Iron-deficiency anemia',
  'None',
  '[
    {
      "doctor_name": "Dr. Madhavi Reddy",
      "consultation_date": "2026-12-01",
      "symptoms": "Dizziness on standing, mild generalized weakness",
      "diagnosis": "Iron Deficiency Anemia + Controlled Hypertension",
      "observations": "BP 134/84 mmHg, Pallor +",
      "treatment_advice": "Oral Iron + Folic acid supplementation once daily, continue Telmisartan 40mg OD.",
      "follow_up_recommendation": "Repeat CBC in 4 weeks.",
      "next_appointment_date": "2026-12-29"
    }
  ]'::jsonb,
  '[
    {
      "test_name": "Complete Blood Count (CBC) & Serum Ferritin",
      "laboratory_name": "Nizam Clinical Lab (Synced HMS)",
      "report_date": "2026-11-30",
      "observations": "Microcytic hypochromic picture consistent with iron deficiency.",
      "verified_by": "Dr. Srinivas Rao",
      "parameters": [
        { "parameter_name": "Hemoglobin (Hb)", "measured_value": "9.8", "unit": "g/dL", "reference_range": "12.0 - 15.5", "abnormal_flag": "low" },
        { "parameter_name": "Platelet Count", "measured_value": "245000", "unit": "cumm", "reference_range": "150000 - 410000", "abnormal_flag": "normal" },
        { "parameter_name": "Serum Ferritin", "measured_value": "11", "unit": "ng/mL", "reference_range": "15 - 150", "abnormal_flag": "low" }
      ]
    }
  ]'::jsonb,
  '[
    {
      "doctor_name": "Dr. Madhavi Reddy",
      "prescription_date": "2026-12-01",
      "notes": "Take iron tablet with citrus juice or water, avoid tea/coffee for 1 hour.",
      "medicines": [
        { "medicine_name": "Ferrous Ascorbate + Folic Acid", "dosage": "100 mg / 1.5 mg", "frequency": "Once daily", "morning": false, "afternoon": true, "night": false, "food_instruction": "After lunch", "duration": "30 days", "instructions": "Avoid taking with milk or calcium" },
        { "medicine_name": "Telmisartan", "dosage": "40 mg", "frequency": "Once daily", "morning": true, "afternoon": false, "night": false, "food_instruction": "Before breakfast", "duration": "60 days", "instructions": "Monitor blood pressure weekly" }
      ]
    }
  ]'::jsonb,
  '[]'::jsonb
)
ON CONFLICT (medi_relay_id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. Secure RPC: Validate API Key & Fetch HMS Dataset from Supabase
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fetch_hms_dataset_by_api_key(
  p_api_key text,
  p_medi_relay_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  trimmed_key text := trim(coalesce(p_api_key, ''));
  filter_mri text := NULLIF(upper(trim(coalesce(p_medi_relay_id, ''))), '');
  src record;
  patient_rows jsonb;
BEGIN
  IF trimmed_key = '' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'unauthorized', true,
      'error', 'Unauthorized: Missing HMS API key. Pass x-hms-api-key header.'
    );
  END IF;

  SELECT *
  INTO src
  FROM hms_api_integrations_dataset
  WHERE api_key = trimmed_key
    AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'unauthorized', true,
      'error', 'Unauthorized: Invalid or inactive HMS API key.'
    );
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'medi_relay_id', p.medi_relay_id,
        'full_name', p.full_name,
        'date_of_birth', coalesce(p.date_of_birth::text, ''),
        'gender', coalesce(p.gender, 'Other'),
        'mobile_number', coalesce(p.mobile_number, ''),
        'email', coalesce(p.email, ''),
        'address', coalesce(p.address, ''),
        'city', coalesce(p.city, ''),
        'state', coalesce(p.state, ''),
        'pin_code', coalesce(p.pin_code, ''),
        'blood_group', coalesce(p.blood_group, ''),
        'emergency_contact_name', coalesce(p.emergency_contact_name, ''),
        'emergency_contact_relation', coalesce(p.emergency_contact_relation, ''),
        'emergency_contact_number', coalesce(p.emergency_contact_number, ''),
        'emergency_info', coalesce(p.emergency_info, ''),
        'known_allergies', coalesce(p.known_allergies, 'None'),
        'consultations', coalesce(p.consultations, '[]'::jsonb),
        'lab_reports', coalesce(p.lab_reports, '[]'::jsonb),
        'prescriptions', coalesce(p.prescriptions, '[]'::jsonb),
        'imaging_reports', coalesce(p.imaging_reports, '[]'::jsonb)
      )
      ORDER BY p.medi_relay_id
    ),
    '[]'::jsonb
  )
  INTO patient_rows
  FROM hms_demo_dataset p
  WHERE p.source_code = src.source_code
    AND (filter_mri IS NULL OR upper(p.medi_relay_id) = filter_mri);

  RETURN jsonb_build_object(
    'ok', true,
    'source_code', src.source_code,
    'source_system', src.source_name,
    'schema_version', src.schema_version,
    'patient_count', jsonb_array_length(patient_rows),
    'patients', patient_rows
  );
END;
$$;

GRANT EXECUTE ON FUNCTION fetch_hms_dataset_by_api_key(text, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Secure RPC: Get Active Demo HMS Connector Config from Supabase
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_demo_hms_connector_config()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  src record;
BEGIN
  SELECT
    source_code,
    source_name,
    integration_type,
    schema_version,
    endpoint_path,
    api_key,
    description
  INTO src
  FROM hms_api_integrations_dataset
  WHERE is_demo = true
    AND is_active = true
  ORDER BY created_at ASC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'No active demo HMS connector found in hms_api_integrations_dataset.'
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'connector', jsonb_build_object(
      'source_code', src.source_code,
      'source_name', src.source_name,
      'integration_type', src.integration_type,
      'schema_version', src.schema_version,
      'endpoint_path', src.endpoint_path,
      'api_key', src.api_key,
      'description', src.description
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION get_demo_hms_connector_config() TO anon, authenticated;
