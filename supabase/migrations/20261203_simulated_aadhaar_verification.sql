-- ============================================================================
-- MediRelay Migration: Simulated Aadhaar Verification & Yearly MediRelay IDs
-- IMPORTANT: For academic demonstration only. Uses strictly synthetic data.
--            No connection to UIDAI, Aadhaar APIs, or ABHA.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Extend existing patients table without breaking existing records
ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS demo_internal_ref text,
  ADD COLUMN IF NOT EXISTS demo_aadhaar_hash text,
  ADD COLUMN IF NOT EXISTS demo_aadhaar_masked text,
  ADD COLUMN IF NOT EXISTS aadhaar_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verification_method text DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

-- Ensure one-to-one uniqueness for simulated demo identities (when present)
CREATE UNIQUE INDEX IF NOT EXISTS patients_demo_internal_ref_uidx
  ON patients (demo_internal_ref)
  WHERE demo_internal_ref IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS patients_demo_aadhaar_hash_uidx
  ON patients (demo_aadhaar_hash)
  WHERE demo_aadhaar_hash IS NOT NULL;

-- 2. Synthetic Verification Dataset Table (Backend/DB only; hidden from direct frontend queries)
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

-- Strictly lock down direct table access so the full synthetic dataset is never exposed to frontend queries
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

-- 3. Seed 12 Clearly Fictional Synthetic Demo Identities (0000-1000-0001 .. 0000-1000-0012)
-- Note: Real UIDAI Aadhaar numbers never begin with 0 or 1.
INSERT INTO simulated_aadhaar_identities (
  demo_aadhaar_id,
  internal_patient_ref,
  full_name,
  date_of_birth,
  gender,
  demo_address,
  city,
  state,
  pin_code
) VALUES
  ('0000-1000-0001', 'SIM-REF-0001', 'Rohan Deshmukh',       '1992-04-18', 'Male',   '14 Lotus Enclave, Baner Road',          'Pune',            'Maharashtra',   '411045'),
  ('0000-1000-0002', 'SIM-REF-0002', 'Meera Nair',           '1988-11-05', 'Female', '27 Backwater View, Edappally',          'Ernakulam',       'Kerala',        '682024'),
  ('0000-1000-0003', 'SIM-REF-0003', 'Karthik Subramanian',  '1995-07-23', 'Male',   '88 Anna Nagar West Extension',          'Chennai',         'Tamil Nadu',    '600101'),
  ('0000-1000-0004', 'SIM-REF-0004', 'Sneha Kulkarni',       '1991-01-12', 'Female', '52 Indiranagar 2nd Stage',              'Bengaluru Urban', 'Karnataka',     '560038'),
  ('0000-1000-0005', 'SIM-REF-0005', 'Arjun Chatterjee',     '1983-09-29', 'Male',   '109 Salt Lake Sector III',              'Kolkata',         'West Bengal',   '700106'),
  ('0000-1000-0006', 'SIM-REF-0006', 'Fatima Siddiqui',      '1997-06-14', 'Female', '19 Gomti Nagar Extension',              'Lucknow',         'Uttar Pradesh', '226010'),
  ('0000-1000-0007', 'SIM-REF-0007', 'Devansh Patel',        '1986-02-27', 'Male',   '304 Satellite Cross Road',              'Ahmedabad',       'Gujarat',       '380015'),
  ('0000-1000-0008', 'SIM-REF-0008', 'Ishita Verma',         '1994-12-03', 'Female', '72 Malviya Nagar Block B',              'Jaipur',          'Rajasthan',     '302017'),
  ('0000-1000-0009', 'SIM-REF-0009', 'Harpreet Gill',        '1979-08-19', 'Male',   '16 Model Town Phase II',                'Ludhiana',        'Punjab',        '141002'),
  ('0000-1000-0010', 'SIM-REF-0010', 'Nandini Reddy',        '1999-03-09', 'Female', '401 Jubilee Hills Road No. 36',         'Hyderabad',       'Telangana',     '500033'),
  ('0000-1000-0011', 'SIM-REF-0011', 'Siddharth Joshi',      '1990-10-25', 'Male',   '63 Shivaji Nagar',                      'Nagpur',          'Maharashtra',   '440010'),
  ('0000-1000-0012', 'SIM-REF-0012', 'Pooja Mahajan',        '1993-05-31', 'Female', '22 Saket District Centre',              'New Delhi',       'Delhi',         '110017'),
  ('0000-2026-0001', 'SIM-REF-2001', 'Aarohi Menon',         '1996-08-15', 'Female', '18 Marine Drive Extension',             'Kozhikode',       'Kerala',        '673001'),
  ('0000-2026-0002', 'SIM-REF-2002', 'Vikramaditya Rao',     '1989-01-24', 'Male',   '42 MG Road, Camp Area',                 'Mysuru',          'Karnataka',     '570001'),
  ('0000-2026-0003', 'SIM-REF-2003', 'Tanvi Kulkarni',       '1994-11-11', 'Female', '75 FC Road, Deccan Gymkhana',           'Pune',            'Maharashtra',   '411004'),
  ('0000-2026-0004', 'SIM-REF-2004', 'Kabir Malhotra',       '1991-03-07', 'Male',   '102 Connaught Circus Block C',          'New Delhi',       'Delhi',         '110001')
ON CONFLICT (demo_aadhaar_id) DO NOTHING;

-- 4. Yearly MediRelay ID Generator (Format: MR-2026-0001)
CREATE SEQUENCE IF NOT EXISTS medi_relay_yearly_id_seq START 1;

CREATE OR REPLACE FUNCTION generate_medi_relay_id()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

-- 5. Secure Single-Record Lookup RPC for Simulated Aadhaar Verification
CREATE OR REPLACE FUNCTION lookup_simulated_aadhaar(p_demo_aadhaar_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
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

  SELECT *
  INTO rec
  FROM simulated_aadhaar_identities
  WHERE demo_aadhaar_id = formatted
    AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'found', false,
      'invalid_format', false,
      'error', 'No matching demo identity found. Please check your demo identifier.'
    );
  END IF;

  computed_hash := encode(digest('medirelay-sim-aadhaar:' || digits, 'sha256'), 'hex');

  SELECT EXISTS(
    SELECT 1
    FROM patients p
    WHERE p.demo_internal_ref = rec.internal_patient_ref
       OR p.demo_aadhaar_hash = computed_hash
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
