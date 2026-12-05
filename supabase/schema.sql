-- MediRelay - Complete Database Schema for Supabase
-- Run this in your Supabase SQL Editor

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. HOSPITALS
CREATE TABLE IF NOT EXISTS hospitals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id text UNIQUE NOT NULL,
  name text NOT NULL,
  address text,
  city text,
  state text,
  pin_code text,
  phone text,
  email text,
  created_at timestamptz DEFAULT now()
);

-- 2. HOSPITAL USERS (Staff mapped to auth.users)
CREATE TABLE IF NOT EXISTS hospital_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id),
  full_name text NOT NULL,
  role text NOT NULL DEFAULT 'staff',
  created_at timestamptz DEFAULT now()
);

-- 3. PATIENTS (Mapped to auth.users or standalone for demo)
CREATE TABLE IF NOT EXISTS patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  medi_relay_id text UNIQUE NOT NULL,
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  date_of_birth date,
  gender text,
  mobile_number text,
  email text UNIQUE,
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
  demo_internal_ref text,
  demo_aadhaar_hash text,
  demo_aadhaar_masked text,
  aadhaar_verified boolean NOT NULL DEFAULT false,
  verification_method text DEFAULT 'manual',
  verified_at timestamptz,
  registration_date timestamptz DEFAULT now(),
  account_status text DEFAULT 'active',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS patients_demo_internal_ref_uidx
  ON patients (demo_internal_ref)
  WHERE demo_internal_ref IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS patients_demo_aadhaar_hash_uidx
  ON patients (demo_aadhaar_hash)
  WHERE demo_aadhaar_hash IS NOT NULL;

-- 4. DOCTORS
CREATE TABLE IF NOT EXISTS doctors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id),
  name text NOT NULL,
  specialization text,
  registration_number text,
  phone text,
  email text,
  created_at timestamptz DEFAULT now()
);

-- 5. CONSULTATIONS
CREATE TABLE IF NOT EXISTS consultations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id),
  doctor_id uuid REFERENCES doctors(id) ON DELETE SET NULL,
  doctor_name text,
  consultation_date date NOT NULL,
  symptoms text,
  diagnosis text,
  observations text,
  treatment_advice text,
  follow_up_recommendation text,
  next_appointment_date date,
  created_at timestamptz DEFAULT now()
);

-- 6. PRESCRIPTIONS & MEDICINES
CREATE TABLE IF NOT EXISTS prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id),
  doctor_id uuid REFERENCES doctors(id) ON DELETE SET NULL,
  doctor_name text,
  prescription_date date NOT NULL,
  document_url text,
  notes text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS prescription_medicines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prescription_id uuid NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  medicine_name text NOT NULL,
  dosage text,
  frequency text,
  morning boolean DEFAULT false,
  afternoon boolean DEFAULT false,
  night boolean DEFAULT false,
  food_instruction text,
  duration text,
  start_date date,
  end_date date,
  instructions text,
  created_at timestamptz DEFAULT now()
);

-- 7. LAB REPORTS & PARAMETERS
CREATE TABLE IF NOT EXISTS lab_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id),
  test_name text,
  laboratory_name text,
  report_date date,
  observations text,
  document_url text,
  ai_extracted jsonb,
  confirmed boolean DEFAULT true,
  verified_at timestamptz DEFAULT now(),
  verified_by text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lab_report_parameters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lab_report_id uuid NOT NULL REFERENCES lab_reports(id) ON DELETE CASCADE,
  parameter_name text,
  measured_value text,
  unit text,
  reference_range text,
  abnormal_flag text,
  created_at timestamptz DEFAULT now()
);

-- 8. IMAGING REPORTS
CREATE TABLE IF NOT EXISTS imaging_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id),
  imaging_type text,
  imaging_date date,
  radiologist_name text,
  report_text text,
  document_url text,
  created_at timestamptz DEFAULT now()
);

-- 9. APPOINTMENTS
CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id),
  doctor_id uuid REFERENCES doctors(id) ON DELETE SET NULL,
  doctor_name text,
  appointment_date date NOT NULL,
  appointment_time text,
  purpose text,
  instructions text,
  status text DEFAULT 'scheduled',
  created_at timestamptz DEFAULT now()
);

-- 10. MEDICINE REMINDERS & RESPONSES
CREATE TABLE IF NOT EXISTS medicine_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  prescription_id uuid REFERENCES prescriptions(id) ON DELETE CASCADE,
  medicine_name text NOT NULL,
  dosage text,
  scheduled_time text NOT NULL,
  food_instruction text,
  start_date date NOT NULL,
  end_date date,
  schedule_label text,
  status text DEFAULT 'active',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reminder_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_id uuid NOT NULL REFERENCES medicine_reminders(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  response_date date NOT NULL,
  scheduled_time text,
  response text,
  created_at timestamptz DEFAULT now()
);

-- 11. NOTIFICATIONS & TIMELINE
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text,
  category text NOT NULL,
  title text NOT NULL,
  body text,
  is_urgent boolean DEFAULT false,
  is_read boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS patient_timeline (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  event_date date NOT NULL,
  event_type text NOT NULL,
  hospital_id text REFERENCES hospitals(hospital_id),
  title text NOT NULL,
  description text,
  record_id uuid,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS medical_handoff_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  summary jsonb,
  summary_text text,
  missing_info jsonb,
  generated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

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

-- SEQUENCE FOR MEDI-RELAY ID (Format: MR-2026-0001)
CREATE SEQUENCE IF NOT EXISTS medi_relay_id_seq START 1006;
ALTER SEQUENCE medi_relay_id_seq RESTART WITH 1006;
CREATE SEQUENCE IF NOT EXISTS medi_relay_yearly_id_seq START 1;

CREATE OR REPLACE FUNCTION generate_medi_relay_id()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  current_year text := to_char(CURRENT_DATE, 'YYYY');
  next_val bigint;
  candidate text;
  exists_already boolean;
BEGIN
  LOOP
    SELECT nextval('medi_relay_yearly_id_seq') INTO next_val;
    candidate := 'MR-' || current_year || '-' || lpad(next_val::text, 4, '0');
    SELECT EXISTS(SELECT 1 FROM patients WHERE medi_relay_id = candidate) INTO exists_already;
    IF NOT exists_already THEN
      RETURN candidate;
    END IF;
  END LOOP;
END;
$$;

-- 12. SIMULATED AADHAAR VERIFICATION DATASET (Backend/DB only; synthetic academic demo data)
CREATE TABLE IF NOT EXISTS simulated_aadhaar_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  demo_aadhaar_id text UNIQUE NOT NULL,
  internal_patient_ref text UNIQUE NOT NULL,
  full_name text NOT NULL,
  date_of_birth date NOT NULL,
  gender text NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  demo_address text NOT NULL,
  city text NOT NULL,
  state text NOT NULL,
  pin_code text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- RLS POLICIES (Open for prototype authenticated/anon clients)
ALTER TABLE hospitals ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospital_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE consultations ENABLE ROW LEVEL SECURITY;
ALTER TABLE prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE prescription_medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_report_parameters ENABLE ROW LEVEL SECURITY;
ALTER TABLE imaging_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE medicine_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminder_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_timeline ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_handoff_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE hospital_integrations ENABLE ROW LEVEL SECURITY;

DO $$ 
DECLARE
  tbl text;
BEGIN
  FOR tbl IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'simulated_aadhaar_identities' LOOP
    EXECUTE format('DROP POLICY IF EXISTS "%s_all" ON %I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "%s_all" ON %I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);', tbl, tbl);
  END LOOP;
END $$;

ALTER TABLE simulated_aadhaar_identities ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "simulated_aadhaar_identities_all" ON simulated_aadhaar_identities;
DROP POLICY IF EXISTS "deny_direct_simulated_aadhaar_access" ON simulated_aadhaar_identities;
CREATE POLICY "deny_direct_simulated_aadhaar_access"
  ON simulated_aadhaar_identities
  FOR ALL
  TO anon, authenticated
  USING (false)
  WITH CHECK (false);
REVOKE ALL ON TABLE simulated_aadhaar_identities FROM anon, authenticated;

-- STORAGE BUCKET (public: true to allow simple viewing and downloads)
INSERT INTO storage.buckets (id, name, public)
VALUES ('medical-documents', 'medical-documents', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "md_storage_all" ON storage.objects;
CREATE POLICY "md_storage_all" ON storage.objects FOR ALL TO anon, authenticated USING (bucket_id = 'medical-documents') WITH CHECK (bucket_id = 'medical-documents');

-- SEED HOSPITALS & DOCTORS
INSERT INTO hospitals (hospital_id, name, address, city, state, pin_code, phone, email) VALUES
('HOSP-001', 'City Care Hospital', '12 Marine Drive, Kochi', 'Kochi', 'Kerala', '682001', '0484-2200100', 'admin@citycare.demo'),
('HOSP-002', 'Metro Medical Centre', '45 MG Road, Kochi', 'Kochi', 'Kerala', '682016', '0484-2200200', 'admin@metromedical.demo')
ON CONFLICT (hospital_id) DO NOTHING;

INSERT INTO doctors (hospital_id, name, specialization, registration_number, phone, email) VALUES
('HOSP-001', 'Dr. Anjali Menon', 'General Medicine', 'KMC-1001', '9800010001', 'anjali@citycare.demo'),
('HOSP-001', 'Dr. Rahul Nair', 'Cardiology', 'KMC-1002', '9800010002', 'rahul@citycare.demo'),
('HOSP-001', 'Dr. Priya Warrier', 'Pediatrics', 'KMC-1003', '9800010003', 'priya@citycare.demo'),
('HOSP-002', 'Dr. Vikram Pillai', 'General Medicine', 'MMC-2001', '9800020001', 'vikram@metromedical.demo'),
('HOSP-002', 'Dr. Sneha Thomas', 'Dermatology', 'MMC-2002', '9800020002', 'sneha@metromedical.demo'),
('HOSP-002', 'Dr. Arjun Krishnan', 'Orthopedics', 'MMC-2003', '9800020003', 'arjun@metromedical.demo')
ON CONFLICT DO NOTHING;

-- SEED DEMO PATIENTS
INSERT INTO patients (medi_relay_id, full_name, date_of_birth, gender, mobile_number, email, address, city, state, pin_code, blood_group, emergency_contact_name, emergency_contact_relation, emergency_contact_number, emergency_info, known_allergies) VALUES
('MR-1001', 'Aarav Sharma', '1990-05-14', 'Male', '9000010001', 'aarav@demo.health', '21 Palm Grove Road', 'Kochi', 'Kerala', '682001', 'O+', 'Meera Sharma', 'Spouse', '9000020001', 'Hypertension, on medication', 'Penicillin'),
('MR-1002', 'Diya Iyer', '1985-09-22', 'Female', '9000010002', 'diya@demo.health', '8 Hill View Lane', 'Kochi', 'Kerala', '682016', 'B+', 'Ravi Iyer', 'Brother', '9000020002', 'Diabetic, diet controlled', 'None'),
('MR-1003', 'Kabir Khan', '1978-03-30', 'Male', '9000010003', 'kabir@demo.health', '45 River Side Street', 'Kochi', 'Kerala', '682006', 'A+', 'Aisha Khan', 'Daughter', '9000020003', 'Asthma since childhood', 'Sulfa drugs'),
('MR-1004', 'Ananya Bose', '1995-11-12', 'Female', '9000010004', 'ananya@demo.health', '3 Lake View Apartment', 'Kochi', 'Kerala', '682031', 'AB+', 'Soumya Bose', 'Sister', '9000020004', 'No major conditions', 'None'),
('MR-1005', 'Vivaan Gupta', '2000-07-08', 'Male', '9000010005', 'vivaan@demo.health', '90 Park Avenue', 'Kochi', 'Kerala', '682020', 'O-', 'Neha Gupta', 'Mother', '9000020005', 'Seasonal allergies', 'Dust, pollen')
ON CONFLICT (medi_relay_id) DO NOTHING;


-- SEED SIMULATED AADHAAR IDENTITIES (Synthetic academic demo dataset; never real Aadhaar numbers)
INSERT INTO simulated_aadhaar_identities (
  demo_aadhaar_id, internal_patient_ref, full_name, date_of_birth, gender, demo_address, city, state, pin_code
) VALUES
  ('0000-1000-0001', 'SIM-REF-0001', 'Rohan Deshmukh',       '1992-04-18', 'Male',   '14 Lotus Enclave, Baner Road',  'Pune',            'Maharashtra',   '411045'),
  ('0000-1000-0002', 'SIM-REF-0002', 'Meera Nair',           '1988-11-05', 'Female', '27 Backwater View, Edappally',  'Ernakulam',       'Kerala',        '682024'),
  ('0000-1000-0003', 'SIM-REF-0003', 'Karthik Subramanian',  '1995-07-23', 'Male',   '88 Anna Nagar West Extension',  'Chennai',         'Tamil Nadu',    '600101'),
  ('0000-1000-0004', 'SIM-REF-0004', 'Sneha Kulkarni',       '1991-01-12', 'Female', '52 Indiranagar 2nd Stage',      'Bengaluru Urban', 'Karnataka',     '560038'),
  ('0000-1000-0005', 'SIM-REF-0005', 'Arjun Chatterjee',     '1983-09-29', 'Male',   '109 Salt Lake Sector III',      'Kolkata',         'West Bengal',   '700106'),
  ('0000-1000-0006', 'SIM-REF-0006', 'Fatima Siddiqui',      '1997-06-14', 'Female', '19 Gomti Nagar Extension',      'Lucknow',         'Uttar Pradesh', '226010'),
  ('0000-1000-0007', 'SIM-REF-0007', 'Devansh Patel',        '1986-02-27', 'Male',   '304 Satellite Cross Road',      'Ahmedabad',       'Gujarat',       '380015'),
  ('0000-1000-0008', 'SIM-REF-0008', 'Ishita Verma',         '1994-12-03', 'Female', '72 Malviya Nagar Block B',      'Jaipur',          'Rajasthan',     '302017'),
  ('0000-1000-0009', 'SIM-REF-0009', 'Harpreet Gill',        '1979-08-19', 'Male',   '16 Model Town Phase II',        'Ludhiana',        'Punjab',        '141002'),
  ('0000-1000-0010', 'SIM-REF-0010', 'Nandini Reddy',        '1999-03-09', 'Female', '401 Jubilee Hills Road No. 36', 'Hyderabad',       'Telangana',     '500033'),
  ('0000-1000-0011', 'SIM-REF-0011', 'Siddharth Joshi',      '1990-10-25', 'Male',   '63 Shivaji Nagar',              'Nagpur',          'Maharashtra',   '440010'),
  ('0000-1000-0012', 'SIM-REF-0012', 'Pooja Mahajan',        '1993-05-31', 'Female', '22 Saket District Centre',      'New Delhi',       'Delhi',         '110017'),
  ('0000-2026-0001', 'SIM-REF-2001', 'Aarohi Menon',         '1996-08-15', 'Female', '18 Marine Drive Extension',     'Kozhikode',       'Kerala',        '673001'),
  ('0000-2026-0002', 'SIM-REF-2002', 'Vikramaditya Rao',     '1989-01-24', 'Male',   '42 MG Road, Camp Area',         'Mysuru',          'Karnataka',     '570001'),
  ('0000-2026-0003', 'SIM-REF-2003', 'Tanvi Kulkarni',       '1994-11-11', 'Female', '75 FC Road, Deccan Gymkhana',   'Pune',            'Maharashtra',   '411004'),
  ('0000-2026-0004', 'SIM-REF-2004', 'Kabir Malhotra',       '1991-03-07', 'Male',   '102 Connaught Circus Block C',  'New Delhi',       'Delhi',         '110001')
ON CONFLICT (demo_aadhaar_id) DO NOTHING;

CREATE OR REPLACE FUNCTION lookup_simulated_aadhaar(p_demo_aadhaar_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  digits text;
  formatted text;
  computed_hash text;
  rec simulated_aadhaar_identities%ROWTYPE;
  already_reg boolean := false;
BEGIN
  digits := regexp_replace(coalesce(p_demo_aadhaar_id, ''), '[^0-9]', '', 'g');
  IF length(digits) <> 12 THEN
    RETURN jsonb_build_object(
      'found', false,
      'invalid_format', true,
      'error', 'Invalid demo identifier format. Expected 12 digits (e.g., 0000-1000-0001).'
    );
  END IF;
  formatted := substr(digits, 1, 4) || '-' || substr(digits, 5, 4) || '-' || substr(digits, 9, 4);
  SELECT * INTO rec FROM simulated_aadhaar_identities WHERE demo_aadhaar_id = formatted AND is_active = true LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'found', false,
      'invalid_format', false,
      'error', 'No matching demo identity found. Please check your demo identifier.'
    );
  END IF;
  computed_hash := encode(digest('medirelay-sim-aadhaar:' || digits, 'sha256'), 'hex');
  SELECT EXISTS(
    SELECT 1 FROM patients p WHERE p.demo_internal_ref = rec.internal_patient_ref OR p.demo_aadhaar_hash = computed_hash
  ) INTO already_reg;
  RETURN jsonb_build_object(
    'found', true,
    'already_registered', already_reg,
    'record', jsonb_build_object(
      'internal_patient_ref', rec.internal_patient_ref,
      'masked_aadhaar', 'XXXX-XXXX-' || substr(digits, 9, 4),
      'full_name', rec.full_name,
      'date_of_birth', rec.date_of_birth::text,
      'gender', rec.gender,
      'address', rec.demo_address,
      'city', rec.city,
      'state', rec.state,
      'pin_code', rec.pin_code
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION generate_medi_relay_id() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION lookup_simulated_aadhaar(text) TO anon, authenticated;

-- ============================================================================
-- 13. PGVECTOR & RAG SYSTEM (Patient Medical Record Vector Indexing)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- Patient Record Embeddings Table (768 dimensions for Gemini text-embedding-004)
CREATE TABLE IF NOT EXISTS patient_record_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  source_table text NOT NULL, -- 'lab_reports', 'consultations', 'prescriptions', 'imaging_reports'
  source_id uuid,
  content text NOT NULL,
  embedding vector(768),
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);

-- Index for fast cosine similarity search
CREATE INDEX IF NOT EXISTS patient_record_embeddings_cosine_idx 
ON patient_record_embeddings 
USING ivfflat (embedding vector_cosine_ops)
WITH (lists = 100);

-- Match Patient Records RPC Function
CREATE OR REPLACE FUNCTION match_patient_records(
  query_embedding vector(768),
  match_mri text,
  match_count int DEFAULT 5,
  similarity_threshold float DEFAULT 0.3
)
RETURNS TABLE (
  id uuid,
  source_table text,
  content text,
  metadata jsonb,
  similarity float
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    r.id,
    r.source_table,
    r.content,
    r.metadata,
    1 - (r.embedding <=> query_embedding) AS similarity
  FROM patient_record_embeddings r
  WHERE r.medi_relay_id = match_mri
    AND 1 - (r.embedding <=> query_embedding) > similarity_threshold
  ORDER BY r.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
