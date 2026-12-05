-- ============================================================================
-- MediRelay Migration: Smart OPD Queue Management & Doctor-Wise Prediction
-- Tables:
--   1. hospital_departments (Linked to hospitals & doctors.department_id)
--   2. doctor_availability (Live doctor status, breaks, and delays)
--   3. doctor_breaks (Audit log of breaks & delays)
--   4. opd_registrations (Doctor-wise daily queues, tokens, & emergency priority)
--   5. doctor_consultation_history (Doctor-wise completed consultation metrics)
--   6. opd_queue_predictions (Calculation snapshots & predictor metadata)
--   7. Existing `notifications` extended with `opd_registration_id` & `opd_dedup_key`
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 0. Shared Session Predicates (Idempotent)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION is_authenticated_patient_owner(p_patient_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM patients p
    WHERE p.id = p_patient_id
      AND auth.uid() IS NOT NULL
      AND (
        p.auth_user_id = auth.uid()
        OR upper(p.medi_relay_id) = upper(coalesce(auth.jwt() -> 'user_metadata' ->> 'medi_relay_id', ''))
      )
  );
$$;

CREATE OR REPLACE FUNCTION is_authenticated_hospital_member(p_hospital_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    EXISTS (
      SELECT 1
      FROM hospital_users hu
      WHERE hu.auth_user_id = auth.uid()
        AND upper(hu.hospital_id) = upper(p_hospital_id)
    )
    OR (
      coalesce(auth.jwt() -> 'user_metadata' ->> 'role', '') = 'hospital'
      AND upper(coalesce(auth.jwt() -> 'user_metadata' ->> 'hospital_id', '')) = upper(p_hospital_id)
    )
  );
$$;

CREATE OR REPLACE FUNCTION assert_actor_session_matches(
  p_role text,
  p_actor_id text
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  meta jsonb := coalesce(auth.jwt() -> 'user_metadata', '{}'::jsonb);
  meta_role text := coalesce(meta ->> 'role', '');
BEGIN
  IF uid IS NULL THEN
    RETURN true;
  END IF;

  IF p_role = 'patient' THEN
    IF meta_role = 'hospital' THEN
      RETURN false;
    END IF;
    RETURN EXISTS (
      SELECT 1 FROM patients p
      WHERE upper(p.medi_relay_id) = upper(trim(p_actor_id))
        AND (
          p.auth_user_id = uid
          OR upper(coalesce(meta ->> 'medi_relay_id', '')) = upper(trim(p_actor_id))
        )
    );
  ELSIF p_role = 'hospital' THEN
    IF meta_role = 'patient' THEN
      RETURN false;
    END IF;
    RETURN is_authenticated_hospital_member(upper(trim(p_actor_id)));
  END IF;

  RETURN false;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Hospital Departments & Link Existing `doctors` Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS hospital_departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  name text NOT NULL,
  default_avg_minutes numeric(6, 2) NOT NULL DEFAULT 12.00 CHECK (default_avg_minutes > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hospital_id, name)
);

ALTER TABLE IF EXISTS doctors
  ADD COLUMN IF NOT EXISTS department_id uuid REFERENCES hospital_departments(id) ON DELETE SET NULL;

-- Backfill departments from existing doctors.specialization
INSERT INTO hospital_departments (hospital_id, name, default_avg_minutes)
SELECT DISTINCT
  d.hospital_id,
  coalesce(NULLIF(trim(d.specialization), ''), 'General Medicine'),
  CASE
    WHEN lower(coalesce(d.specialization, '')) LIKE '%cardio%' THEN 18.00
    WHEN lower(coalesce(d.specialization, '')) LIKE '%ortho%' THEN 15.00
    WHEN lower(coalesce(d.specialization, '')) LIKE '%pediat%' THEN 13.00
    WHEN lower(coalesce(d.specialization, '')) LIKE '%dermat%' THEN 11.00
    ELSE 10.00
  END
FROM doctors d
ON CONFLICT (hospital_id, name) DO NOTHING;

-- Ensure every hospital has at least General Medicine department if no doctors exist yet
INSERT INTO hospital_departments (hospital_id, name, default_avg_minutes)
SELECT h.hospital_id, 'General Medicine', 12.00
FROM hospitals h
WHERE NOT EXISTS (
  SELECT 1 FROM hospital_departments hd WHERE hd.hospital_id = h.hospital_id
)
ON CONFLICT (hospital_id, name) DO NOTHING;

-- Link existing doctors to their hospital_departments row
UPDATE doctors d
SET department_id = hd.id
FROM hospital_departments hd
WHERE d.department_id IS NULL
  AND d.hospital_id = hd.hospital_id
  AND hd.name = coalesce(NULLIF(trim(d.specialization), ''), 'General Medicine');

-- ----------------------------------------------------------------------------
-- 2. Doctor Availability & Breaks Tables
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS doctor_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid UNIQUE NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  department_id uuid REFERENCES hospital_departments(id) ON DELETE SET NULL,
  availability_status text NOT NULL DEFAULT 'available' CHECK (
    availability_status IN ('available', 'on_break', 'unavailable', 'in_emergency')
  ),
  break_started_at timestamptz,
  break_expected_end_at timestamptz,
  break_duration_minutes integer NOT NULL DEFAULT 0 CHECK (break_duration_minutes >= 0),
  manual_delay_minutes integer NOT NULL DEFAULT 0 CHECK (manual_delay_minutes >= 0),
  status_note text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS doctor_availability_hosp_idx
  ON doctor_availability (hospital_id, availability_status);

INSERT INTO doctor_availability (doctor_id, hospital_id, department_id, availability_status)
SELECT d.id, d.hospital_id, d.department_id, 'available'
FROM doctors d
ON CONFLICT (doctor_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS doctor_breaks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  break_type text NOT NULL CHECK (break_type IN ('break', 'delay', 'unavailable', 'emergency_hold')),
  started_at timestamptz NOT NULL DEFAULT now(),
  expected_end_at timestamptz,
  ended_at timestamptz,
  duration_minutes integer NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
  note text,
  recorded_by_staff text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS doctor_breaks_doc_idx
  ON doctor_breaks (doctor_id, started_at DESC);

-- ----------------------------------------------------------------------------
-- 3. OPD Registrations (Doctor-Wise Independent Queues)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS opd_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES hospital_departments(id),
  doctor_id uuid NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  queue_date date NOT NULL DEFAULT CURRENT_DATE,
  token_seq integer NOT NULL,
  token_number text NOT NULL,
  priority_type text NOT NULL DEFAULT 'normal' CHECK (priority_type IN ('normal', 'emergency')),
  queue_status text NOT NULL DEFAULT 'Waiting' CHECK (
    queue_status IN ('Waiting', 'In Consultation', 'Completed', 'Cancelled', 'Missed')
  ),
  chief_complaint text,
  registered_at timestamptz NOT NULL DEFAULT now(),
  consultation_started_at timestamptz,
  consultation_completed_at timestamptz,
  actual_duration_minutes numeric(6, 2),
  predicted_wait_minutes numeric(6, 2) NOT NULL DEFAULT 0,
  estimated_consultation_at timestamptz NOT NULL DEFAULT now(),
  patients_ahead_count integer NOT NULL DEFAULT 0,
  last_notified_wait_minutes numeric(6, 2),
  approaching_notified boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hospital_id, doctor_id, queue_date, token_seq),
  UNIQUE (hospital_id, doctor_id, queue_date, token_number)
);

CREATE INDEX IF NOT EXISTS opd_registrations_doc_queue_idx
  ON opd_registrations (hospital_id, doctor_id, queue_date, queue_status, priority_type, token_seq);

CREATE INDEX IF NOT EXISTS opd_registrations_patient_idx
  ON opd_registrations (medi_relay_id, queue_date DESC, registered_at DESC);

-- ----------------------------------------------------------------------------
-- 4. Doctor-Wise Consultation History Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS doctor_consultation_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  opd_registration_id uuid UNIQUE REFERENCES opd_registrations(id) ON DELETE SET NULL,
  doctor_id uuid NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES hospital_departments(id),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  token_number text NOT NULL,
  priority_type text NOT NULL DEFAULT 'normal',
  registered_at timestamptz NOT NULL,
  consultation_started_at timestamptz,
  consultation_completed_at timestamptz,
  actual_duration_minutes numeric(6, 2) CHECK (actual_duration_minutes >= 0),
  queue_status text NOT NULL,
  hour_of_day integer CHECK (hour_of_day BETWEEN 0 AND 23),
  day_of_week integer CHECK (day_of_week BETWEEN 0 AND 6),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS doctor_consult_hist_doc_idx
  ON doctor_consultation_history (doctor_id, queue_status, consultation_completed_at DESC);

CREATE INDEX IF NOT EXISTS doctor_consult_hist_dept_idx
  ON doctor_consultation_history (department_id, queue_status, consultation_completed_at DESC);

-- Seed synthetic historical consultations for seeded doctors (doctor-wise varied durations)
DO $$
DECLARE
  doc record;
  pat record;
  base_min numeric;
  i integer;
  st_ts timestamptz;
  end_ts timestamptz;
  dur numeric;
  hist_count integer;
BEGIN
  SELECT * INTO pat FROM patients WHERE medi_relay_id = 'MR-1001' LIMIT 1;
  IF pat.id IS NULL THEN
    SELECT * INTO pat FROM patients LIMIT 1;
  END IF;

  IF pat.id IS NOT NULL THEN
    FOR doc IN SELECT d.*, hd.id AS hd_id FROM doctors d LEFT JOIN hospital_departments hd ON hd.id = d.department_id LOOP
      SELECT count(*) INTO hist_count FROM doctor_consultation_history WHERE doctor_id = doc.id;
      IF hist_count = 0 AND doc.hd_id IS NOT NULL THEN
        base_min := CASE
          WHEN lower(coalesce(doc.specialization, '')) LIKE '%cardio%' THEN 18.0
          WHEN lower(coalesce(doc.specialization, '')) LIKE '%ortho%' THEN 15.0
          WHEN lower(coalesce(doc.specialization, '')) LIKE '%pediat%' THEN 13.0
          WHEN lower(coalesce(doc.specialization, '')) LIKE '%dermat%' THEN 11.0
          ELSE 9.5
        END;

        FOR i IN 1..6 LOOP
          dur := round((base_min + ((i - 3) * 1.2))::numeric, 2);
          st_ts := date_trunc('day', now()) - ((7 - i) || ' days')::interval + interval '10 hours' + (i * interval '25 minutes');
          end_ts := st_ts + (dur || ' minutes')::interval;
          INSERT INTO doctor_consultation_history (
            doctor_id, hospital_id, department_id, patient_id, medi_relay_id,
            token_number, priority_type, registered_at, consultation_started_at,
            consultation_completed_at, actual_duration_minutes, queue_status,
            hour_of_day, day_of_week
          )
          VALUES (
            doc.id, doc.hospital_id, doc.hd_id, pat.id, pat.medi_relay_id,
            'HIST-' || lpad(i::text, 3, '0'), 'normal', st_ts - interval '15 minutes',
            st_ts, end_ts, dur, 'Completed',
            extract(hour FROM st_ts)::int, extract(dow FROM st_ts)::int
          );
        END LOOP;
      END IF;
    END LOOP;
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 5. Queue Prediction Snapshots Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS opd_queue_predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  opd_registration_id uuid NOT NULL REFERENCES opd_registrations(id) ON DELETE CASCADE,
  patients_ahead integer NOT NULL,
  doctor_avg_duration_minutes numeric(6, 2) NOT NULL,
  prediction_basis text NOT NULL,
  current_consult_remaining_minutes numeric(6, 2) NOT NULL DEFAULT 0,
  break_delay_minutes numeric(6, 2) NOT NULL DEFAULT 0,
  emergency_delay_minutes numeric(6, 2) NOT NULL DEFAULT 0,
  workload_factor numeric(5, 3) NOT NULL DEFAULT 1.000,
  estimated_wait_minutes numeric(6, 2) NOT NULL,
  estimated_consultation_at timestamptz NOT NULL,
  model_version text NOT NULL DEFAULT 'historical-average-v1',
  calculated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS opd_queue_predictions_reg_idx
  ON opd_queue_predictions (opd_registration_id, calculated_at DESC);

-- ----------------------------------------------------------------------------
-- 6. Extend Existing `notifications` Table (Deduplicated OPD Alerts)
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS notifications
  ADD COLUMN IF NOT EXISTS hospital_id text REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS target_role text NOT NULL DEFAULT 'patient',
  ADD COLUMN IF NOT EXISTS opd_registration_id uuid REFERENCES opd_registrations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS opd_dedup_key text;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_opd_dedup_uidx
  ON notifications (opd_dedup_key)
  WHERE opd_dedup_key IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security Policies (Hospital & Patient Isolation)
-- ----------------------------------------------------------------------------
ALTER TABLE hospital_departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctor_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctor_breaks ENABLE ROW LEVEL SECURITY;
ALTER TABLE opd_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE doctor_consultation_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE opd_queue_predictions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- Departments & doctor availability are readable directory info
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'hospital_departments' AND policyname = 'hospital_departments_read'
  ) THEN
    CREATE POLICY "hospital_departments_read" ON hospital_departments FOR SELECT TO anon, authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'doctor_availability' AND policyname = 'doctor_availability_read'
  ) THEN
    CREATE POLICY "doctor_availability_read" ON doctor_availability FOR SELECT TO anon, authenticated USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'opd_registrations' AND policyname = 'opd_registrations_auth_select'
  ) THEN
    CREATE POLICY "opd_registrations_auth_select"
      ON opd_registrations FOR SELECT TO authenticated
      USING (
        is_authenticated_patient_owner(patient_id)
        OR is_authenticated_hospital_member(hospital_id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'doctor_consultation_history' AND policyname = 'doctor_consult_hist_hospital_select'
  ) THEN
    CREATE POLICY "doctor_consult_hist_hospital_select"
      ON doctor_consultation_history FOR SELECT TO authenticated
      USING (is_authenticated_hospital_member(hospital_id));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'opd_queue_predictions' AND policyname = 'opd_queue_predictions_auth_select'
  ) THEN
    CREATE POLICY "opd_queue_predictions_auth_select"
      ON opd_queue_predictions FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM opd_registrations r
          WHERE r.id = opd_queue_predictions.opd_registration_id
            AND (is_authenticated_patient_owner(r.patient_id) OR is_authenticated_hospital_member(r.hospital_id))
        )
      );
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 8. Concurrency-Safe Atomic Token Registration RPC
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION register_opd_token_atomic(
  p_actor_role text,
  p_actor_id text,
  p_hospital_id text,
  p_doctor_id uuid,
  p_medi_relay_id text,
  p_priority_type text DEFAULT 'normal',
  p_chief_complaint text DEFAULT NULL,
  p_queue_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_role text := lower(trim(coalesce(p_actor_role, '')));
  clean_actor text := upper(trim(coalesce(p_actor_id, '')));
  clean_hosp text := upper(trim(coalesce(p_hospital_id, '')));
  clean_mri text := upper(trim(coalesce(p_medi_relay_id, '')));
  clean_prio text := lower(trim(coalesce(p_priority_type, 'normal')));
  v_date date := coalesce(p_queue_date, CURRENT_DATE);
  doc doctors%ROWTYPE;
  pat patients%ROWTYPE;
  dept_id uuid;
  next_seq integer;
  tok_num text;
  existing_active opd_registrations%ROWTYPE;
  reg opd_registrations%ROWTYPE;
BEGIN
  IF clean_role NOT IN ('patient', 'hospital') OR clean_actor = '' THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized actor.');
  END IF;

  IF NOT assert_actor_session_matches(clean_role, clean_actor) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized session.');
  END IF;

  IF clean_role = 'patient' THEN
    IF clean_mri <> clean_actor THEN
      RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Patients can only register OPD tokens for themselves.');
    END IF;
    IF clean_prio <> 'normal' THEN
      RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Emergency priority tokens can only be issued by hospital staff.');
    END IF;
  ELSE
    IF clean_hosp <> clean_actor THEN
      RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Cannot register OPD tokens for another hospital.');
    END IF;
  END IF;

  IF clean_prio NOT IN ('normal', 'emergency') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid priority type.');
  END IF;

  SELECT * INTO doc FROM doctors WHERE id = p_doctor_id AND upper(hospital_id) = clean_hosp;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Selected doctor does not belong to this hospital.');
  END IF;

  SELECT * INTO pat FROM patients WHERE upper(medi_relay_id) = clean_mri;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Patient with MediRelay ID ' || clean_mri || ' not found.');
  END IF;

  dept_id := doc.department_id;
  IF dept_id IS NULL THEN
    SELECT id INTO dept_id
    FROM hospital_departments
    WHERE upper(hospital_id) = clean_hosp
    ORDER BY created_at ASC
    LIMIT 1;
  END IF;

  -- Prevent duplicate active token for same patient + same doctor + same day
  SELECT * INTO existing_active
  FROM opd_registrations
  WHERE hospital_id = doc.hospital_id
    AND doctor_id = doc.id
    AND patient_id = pat.id
    AND queue_date = v_date
    AND queue_status IN ('Waiting', 'In Consultation')
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'Patient already has an active token (' || existing_active.token_number || ') with ' || doc.name || ' today.'
    );
  END IF;

  -- Transaction-scoped advisory lock prevents duplicate token numbers under concurrency
  PERFORM pg_advisory_xact_lock(hashtext(doc.hospital_id || ':' || doc.id::text || ':' || v_date::text));

  SELECT coalesce(max(token_seq), 0) + 1
  INTO next_seq
  FROM opd_registrations
  WHERE hospital_id = doc.hospital_id
    AND doctor_id = doc.id
    AND queue_date = v_date;

  tok_num := CASE WHEN clean_prio = 'emergency' THEN 'EMG-' ELSE 'OPD-' END || lpad(next_seq::text, 3, '0');

  INSERT INTO opd_registrations (
    hospital_id,
    department_id,
    doctor_id,
    patient_id,
    medi_relay_id,
    queue_date,
    token_seq,
    token_number,
    priority_type,
    queue_status,
    chief_complaint
  )
  VALUES (
    doc.hospital_id,
    dept_id,
    doc.id,
    pat.id,
    pat.medi_relay_id,
    v_date,
    next_seq,
    tok_num,
    clean_prio,
    'Waiting',
    NULLIF(trim(coalesce(p_chief_complaint, '')), '')
  )
  RETURNING * INTO reg;

  RETURN jsonb_build_object(
    'ok', true,
    'registration', row_to_json(reg)::jsonb
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 9. RPC: Update Consultation Status (Hospital Staff Only) + Record History
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_opd_registration_status(
  p_registration_id uuid,
  p_hospital_id text,
  p_new_status text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_hosp text := upper(trim(coalesce(p_hospital_id, '')));
  clean_status text := trim(coalesce(p_new_status, ''));
  reg opd_registrations%ROWTYPE;
  active_consult opd_registrations%ROWTYPE;
  v_started timestamptz;
  v_completed timestamptz;
  v_duration numeric(6, 2);
BEGIN
  IF NOT assert_actor_session_matches('hospital', clean_hosp) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized hospital access.');
  END IF;

  IF clean_status NOT IN ('Waiting', 'In Consultation', 'Completed', 'Cancelled', 'Missed') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid queue status.');
  END IF;

  SELECT * INTO reg FROM opd_registrations WHERE id = p_registration_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'OPD registration not found.');
  END IF;

  IF upper(reg.hospital_id) <> clean_hosp THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Access denied: token belongs to another hospital.');
  END IF;

  IF clean_status = 'In Consultation' THEN
    SELECT * INTO active_consult
    FROM opd_registrations
    WHERE doctor_id = reg.doctor_id
      AND queue_date = reg.queue_date
      AND queue_status = 'In Consultation'
      AND id <> reg.id
    LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'Doctor already has token ' || active_consult.token_number || ' in consultation. Complete or update it first.'
      );
    END IF;

    UPDATE opd_registrations
    SET
      queue_status = 'In Consultation',
      consultation_started_at = coalesce(consultation_started_at, now()),
      predicted_wait_minutes = 0,
      patients_ahead_count = 0,
      updated_at = now()
    WHERE id = reg.id
    RETURNING * INTO reg;

  ELSIF clean_status = 'Completed' THEN
    v_started := coalesce(reg.consultation_started_at, reg.registered_at);
    v_completed := now();
    v_duration := round(greatest(extract(epoch FROM (v_completed - v_started)) / 60.0, 1.0)::numeric, 2);

    UPDATE opd_registrations
    SET
      queue_status = 'Completed',
      consultation_started_at = v_started,
      consultation_completed_at = v_completed,
      actual_duration_minutes = v_duration,
      predicted_wait_minutes = 0,
      patients_ahead_count = 0,
      updated_at = now()
    WHERE id = reg.id
    RETURNING * INTO reg;

    INSERT INTO doctor_consultation_history (
      opd_registration_id, doctor_id, hospital_id, department_id, patient_id,
      medi_relay_id, token_number, priority_type, registered_at,
      consultation_started_at, consultation_completed_at, actual_duration_minutes,
      queue_status, hour_of_day, day_of_week
    )
    VALUES (
      reg.id, reg.doctor_id, reg.hospital_id, reg.department_id, reg.patient_id,
      reg.medi_relay_id, reg.token_number, reg.priority_type, reg.registered_at,
      v_started, v_completed, v_duration,
      'Completed', extract(hour FROM v_started)::int, extract(dow FROM v_started)::int
    )
    ON CONFLICT (opd_registration_id) DO UPDATE
    SET
      consultation_completed_at = EXCLUDED.consultation_completed_at,
      actual_duration_minutes = EXCLUDED.actual_duration_minutes,
      queue_status = EXCLUDED.queue_status;

  ELSE
    -- Cancelled, Missed, or Waiting reset
    UPDATE opd_registrations
    SET
      queue_status = clean_status,
      consultation_completed_at = CASE WHEN clean_status IN ('Cancelled', 'Missed') THEN now() ELSE NULL END,
      updated_at = now()
    WHERE id = reg.id
    RETURNING * INTO reg;

    IF clean_status IN ('Cancelled', 'Missed') THEN
      INSERT INTO doctor_consultation_history (
        opd_registration_id, doctor_id, hospital_id, department_id, patient_id,
        medi_relay_id, token_number, priority_type, registered_at,
        consultation_started_at, consultation_completed_at, actual_duration_minutes,
        queue_status, hour_of_day, day_of_week
      )
      VALUES (
        reg.id, reg.doctor_id, reg.hospital_id, reg.department_id, reg.patient_id,
        reg.medi_relay_id, reg.token_number, reg.priority_type, reg.registered_at,
        reg.consultation_started_at, now(), 0,
        clean_status, extract(hour FROM reg.registered_at)::int, extract(dow FROM reg.registered_at)::int
      )
      ON CONFLICT (opd_registration_id) DO UPDATE
      SET queue_status = EXCLUDED.queue_status, consultation_completed_at = EXCLUDED.consultation_completed_at;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'registration', row_to_json(reg)::jsonb
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. RPC: Update Doctor Availability & Record Breaks/Delays (Hospital Only)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_doctor_availability(
  p_doctor_id uuid,
  p_hospital_id text,
  p_availability_status text,
  p_break_duration_minutes integer DEFAULT 0,
  p_manual_delay_minutes integer DEFAULT 0,
  p_note text DEFAULT NULL,
  p_staff_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_hosp text := upper(trim(coalesce(p_hospital_id, '')));
  clean_status text := lower(trim(coalesce(p_availability_status, 'available')));
  doc doctors%ROWTYPE;
  avail doctor_availability%ROWTYPE;
  v_break_start timestamptz := NULL;
  v_break_end timestamptz := NULL;
BEGIN
  IF NOT assert_actor_session_matches('hospital', clean_hosp) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized.');
  END IF;

  IF clean_status NOT IN ('available', 'on_break', 'unavailable', 'in_emergency') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid availability status.');
  END IF;

  SELECT * INTO doc FROM doctors WHERE id = p_doctor_id AND upper(hospital_id) = clean_hosp;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Doctor not found for this hospital.');
  END IF;

  IF clean_status = 'on_break' THEN
    v_break_start := now();
    IF coalesce(p_break_duration_minutes, 0) > 0 THEN
      v_break_end := now() + (p_break_duration_minutes || ' minutes')::interval;
    END IF;
  END IF;

  INSERT INTO doctor_availability (
    doctor_id, hospital_id, department_id, availability_status,
    break_started_at, break_expected_end_at, break_duration_minutes,
    manual_delay_minutes, status_note, updated_at
  )
  VALUES (
    doc.id, doc.hospital_id, doc.department_id, clean_status,
    v_break_start, v_break_end, greatest(coalesce(p_break_duration_minutes, 0), 0),
    greatest(coalesce(p_manual_delay_minutes, 0), 0), NULLIF(trim(coalesce(p_note, '')), ''), now()
  )
  ON CONFLICT (doctor_id) DO UPDATE
  SET
    availability_status = EXCLUDED.availability_status,
    break_started_at = EXCLUDED.break_started_at,
    break_expected_end_at = EXCLUDED.break_expected_end_at,
    break_duration_minutes = EXCLUDED.break_duration_minutes,
    manual_delay_minutes = EXCLUDED.manual_delay_minutes,
    status_note = EXCLUDED.status_note,
    updated_at = now()
  RETURNING * INTO avail;

  -- Close prior open break log if returning available, or insert new break/delay log
  IF clean_status = 'available' THEN
    UPDATE doctor_breaks
    SET ended_at = now()
    WHERE doctor_id = doc.id AND ended_at IS NULL;
  END IF;

  IF clean_status <> 'available' OR coalesce(p_manual_delay_minutes, 0) > 0 THEN
    INSERT INTO doctor_breaks (
      doctor_id, hospital_id, break_type, started_at, expected_end_at,
      duration_minutes, note, recorded_by_staff
    )
    VALUES (
      doc.id,
      doc.hospital_id,
      CASE
        WHEN clean_status = 'on_break' THEN 'break'
        WHEN clean_status = 'unavailable' THEN 'unavailable'
        WHEN clean_status = 'in_emergency' THEN 'emergency_hold'
        ELSE 'delay'
      END,
      now(),
      v_break_end,
      greatest(coalesce(p_break_duration_minutes, 0), coalesce(p_manual_delay_minutes, 0)),
      NULLIF(trim(coalesce(p_note, '')), ''),
      NULLIF(trim(coalesce(p_staff_name, '')), '')
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'availability', row_to_json(avail)::jsonb
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. RPCs: Read Directory, Patient OPD Tokens, Hospital Doctor Queues & Predictor Inputs
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_opd_directory()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN jsonb_build_object(
    'ok', true,
    'hospitals', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'hospital_id', h.hospital_id,
          'name', h.name,
          'city', h.city,
          'state', h.state
        )
        ORDER BY h.name ASC
      )
      FROM hospitals h
    ), '[]'::jsonb),
    'departments', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', hd.id,
          'hospital_id', hd.hospital_id,
          'name', hd.name,
          'default_avg_minutes', hd.default_avg_minutes
        )
        ORDER BY hd.name ASC
      )
      FROM hospital_departments hd
    ), '[]'::jsonb),
    'doctors', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', d.id,
          'hospital_id', d.hospital_id,
          'department_id', d.department_id,
          'name', d.name,
          'specialization', d.specialization,
          'availability_status', coalesce(da.availability_status, 'available'),
          'break_duration_minutes', coalesce(da.break_duration_minutes, 0),
          'manual_delay_minutes', coalesce(da.manual_delay_minutes, 0),
          'status_note', da.status_note
        )
        ORDER BY d.name ASC
      )
      FROM doctors d
      LEFT JOIN doctor_availability da ON da.doctor_id = d.id
    ), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION get_patient_opd_registrations(
  p_medi_relay_id text,
  p_queue_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_mri text := upper(trim(coalesce(p_medi_relay_id, '')));
BEGIN
  IF clean_mri = '' OR NOT assert_actor_session_matches('patient', clean_mri) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized patient session.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'registrations', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'hospital_id', r.hospital_id,
          'hospital_name', h.name,
          'department_id', r.department_id,
          'department_name', hd.name,
          'doctor_id', r.doctor_id,
          'doctor_name', d.name,
          'doctor_availability_status', coalesce(da.availability_status, 'available'),
          'doctor_status_note', da.status_note,
          'patient_id', r.patient_id,
          'medi_relay_id', r.medi_relay_id,
          'queue_date', r.queue_date,
          'token_number', r.token_number,
          'priority_type', r.priority_type,
          'queue_status', r.queue_status,
          'chief_complaint', r.chief_complaint,
          'registered_at', r.registered_at,
          'consultation_started_at', r.consultation_started_at,
          'consultation_completed_at', r.consultation_completed_at,
          'actual_duration_minutes', r.actual_duration_minutes,
          'predicted_wait_minutes', r.predicted_wait_minutes,
          'estimated_consultation_at', r.estimated_consultation_at,
          'patients_ahead_count', r.patients_ahead_count,
          'updated_at', r.updated_at
        )
        ORDER BY r.queue_date DESC, r.registered_at DESC
      )
      FROM opd_registrations r
      JOIN hospitals h ON h.hospital_id = r.hospital_id
      JOIN hospital_departments hd ON hd.id = r.department_id
      JOIN doctors d ON d.id = r.doctor_id
      LEFT JOIN doctor_availability da ON da.doctor_id = d.id
      WHERE upper(r.medi_relay_id) = clean_mri
    ), '[]'::jsonb)
  );
END;
$$;

CREATE OR REPLACE FUNCTION get_hospital_opd_dashboard(
  p_hospital_id text,
  p_queue_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_hosp text := upper(trim(coalesce(p_hospital_id, '')));
  v_date date := coalesce(p_queue_date, CURRENT_DATE);
BEGIN
  IF clean_hosp = '' OR NOT assert_actor_session_matches('hospital', clean_hosp) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized hospital session.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'queue_date', v_date,
    'registrations', coalesce((
      SELECT jsonb_agg(
        jsonb_build_object(
          'id', r.id,
          'hospital_id', r.hospital_id,
          'department_id', r.department_id,
          'department_name', hd.name,
          'doctor_id', r.doctor_id,
          'doctor_name', d.name,
          'patient_id', r.patient_id,
          'medi_relay_id', r.medi_relay_id,
          'patient_name', pat.full_name,
          'queue_date', r.queue_date,
          'token_seq', r.token_seq,
          'token_number', r.token_number,
          'priority_type', r.priority_type,
          'queue_status', r.queue_status,
          'chief_complaint', r.chief_complaint,
          'registered_at', r.registered_at,
          'consultation_started_at', r.consultation_started_at,
          'consultation_completed_at', r.consultation_completed_at,
          'actual_duration_minutes', r.actual_duration_minutes,
          'predicted_wait_minutes', r.predicted_wait_minutes,
          'estimated_consultation_at', r.estimated_consultation_at,
          'patients_ahead_count', r.patients_ahead_count
        )
        ORDER BY (r.queue_status = 'In Consultation') DESC, (r.priority_type = 'emergency') DESC, r.token_seq ASC
      )
      FROM opd_registrations r
      JOIN hospital_departments hd ON hd.id = r.department_id
      JOIN doctors d ON d.id = r.doctor_id
      JOIN patients pat ON pat.id = r.patient_id
      WHERE upper(r.hospital_id) = clean_hosp
        AND r.queue_date = v_date
    ), '[]'::jsonb),
    'history_stats', coalesce((
      SELECT jsonb_agg(row_to_json(t))
      FROM (
        SELECT
          d.id AS doctor_id,
          d.department_id,
          hd.default_avg_minutes,
          (
            SELECT count(*)::int
            FROM doctor_consultation_history h
            WHERE h.doctor_id = d.id AND h.queue_status = 'Completed' AND h.actual_duration_minutes > 0
          ) AS doctor_completed_count,
          (
            SELECT round(avg(h.actual_duration_minutes)::numeric, 2)
            FROM doctor_consultation_history h
            WHERE h.doctor_id = d.id AND h.queue_status = 'Completed' AND h.actual_duration_minutes > 0
          ) AS doctor_avg_minutes,
          (
            SELECT round(avg(h.actual_duration_minutes)::numeric, 2)
            FROM doctor_consultation_history h
            WHERE h.department_id = d.department_id AND h.queue_status = 'Completed' AND h.actual_duration_minutes > 0
          ) AS department_avg_minutes
        FROM doctors d
        LEFT JOIN hospital_departments hd ON hd.id = d.department_id
        WHERE upper(d.hospital_id) = clean_hosp
      ) t
    ), '[]'::jsonb)
  );
END;
$$;

-- Server-only helper for TypeScript predictor recalculation
CREATE OR REPLACE FUNCTION get_doctor_queue_prediction_inputs(
  p_doctor_id uuid,
  p_queue_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date date := coalesce(p_queue_date, CURRENT_DATE);
  doc doctors%ROWTYPE;
  hosp_name text;
  dept hospital_departments%ROWTYPE;
  avail doctor_availability%ROWTYPE;
  v_current_hour integer := extract(hour FROM now())::int;
BEGIN
  SELECT * INTO doc FROM doctors WHERE id = p_doctor_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Doctor not found.');
  END IF;

  SELECT name INTO hosp_name FROM hospitals WHERE hospital_id = doc.hospital_id;
  SELECT * INTO dept FROM hospital_departments WHERE id = doc.department_id;
  SELECT * INTO avail FROM doctor_availability WHERE doctor_id = doc.id;

  RETURN jsonb_build_object(
    'ok', true,
    'doctor', jsonb_build_object(
      'id', doc.id,
      'name', doc.name,
      'hospital_id', doc.hospital_id,
      'hospital_name', hosp_name,
      'department_id', doc.department_id,
      'department_name', coalesce(dept.name, doc.specialization, 'General Medicine'),
      'department_default_avg', coalesce(dept.default_avg_minutes, 12.0)
    ),
    'availability', row_to_json(avail)::jsonb,
    'registrations', coalesce((
      SELECT jsonb_agg(row_to_json(r) ORDER BY (r.priority_type = 'emergency') DESC, r.token_seq ASC)
      FROM opd_registrations r
      WHERE r.doctor_id = doc.id AND r.queue_date = v_date
    ), '[]'::jsonb),
    'doctor_history', coalesce((
      SELECT jsonb_agg(h.actual_duration_minutes ORDER BY h.consultation_completed_at DESC)
      FROM (
        SELECT actual_duration_minutes, consultation_completed_at
        FROM doctor_consultation_history
        WHERE doctor_id = doc.id AND queue_status = 'Completed' AND actual_duration_minutes > 0
        ORDER BY consultation_completed_at DESC
        LIMIT 50
      ) h
    ), '[]'::jsonb),
    'hour_bucket_history', coalesce((
      SELECT jsonb_agg(h.actual_duration_minutes)
      FROM (
        SELECT actual_duration_minutes
        FROM doctor_consultation_history
        WHERE doctor_id = doc.id
          AND queue_status = 'Completed'
          AND actual_duration_minutes > 0
          AND abs(coalesce(hour_of_day, v_current_hour) - v_current_hour) <= 2
        ORDER BY consultation_completed_at DESC
        LIMIT 30
      ) h
    ), '[]'::jsonb),
    'department_history', coalesce((
      SELECT jsonb_agg(h.actual_duration_minutes)
      FROM (
        SELECT actual_duration_minutes
        FROM doctor_consultation_history
        WHERE department_id = doc.department_id AND queue_status = 'Completed' AND actual_duration_minutes > 0
        ORDER BY consultation_completed_at DESC
        LIMIT 50
      ) h
    ), '[]'::jsonb)
  );
END;
$$;

-- Server-only RPC to persist recalculated estimates + snapshots + deduplicated notifications
CREATE OR REPLACE FUNCTION apply_doctor_queue_predictions(
  p_doctor_id uuid,
  p_hospital_id text,
  p_updates jsonb,
  p_notifications jsonb DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  u jsonb;
  n jsonb;
  v_reg_id uuid;
BEGIN
  IF p_updates IS NOT NULL AND jsonb_typeof(p_updates) = 'array' THEN
    FOR u IN SELECT * FROM jsonb_array_elements(p_updates)
    LOOP
      v_reg_id := (u ->> 'opd_registration_id')::uuid;

      UPDATE opd_registrations
      SET
        predicted_wait_minutes = (u ->> 'estimated_wait_minutes')::numeric,
        estimated_consultation_at = (u ->> 'estimated_consultation_at')::timestamptz,
        patients_ahead_count = (u ->> 'patients_ahead')::int,
        last_notified_wait_minutes = coalesce((u ->> 'new_last_notified_wait_minutes')::numeric, last_notified_wait_minutes),
        approaching_notified = coalesce((u ->> 'approaching_notified')::boolean, approaching_notified),
        updated_at = now()
      WHERE id = v_reg_id AND doctor_id = p_doctor_id;

      INSERT INTO opd_queue_predictions (
        doctor_id,
        hospital_id,
        opd_registration_id,
        patients_ahead,
        doctor_avg_duration_minutes,
        prediction_basis,
        current_consult_remaining_minutes,
        break_delay_minutes,
        emergency_delay_minutes,
        workload_factor,
        estimated_wait_minutes,
        estimated_consultation_at,
        model_version
      )
      VALUES (
        p_doctor_id,
        p_hospital_id,
        v_reg_id,
        (u ->> 'patients_ahead')::int,
        (u ->> 'doctor_avg_duration_minutes')::numeric,
        u ->> 'prediction_basis',
        coalesce((u ->> 'current_consult_remaining_minutes')::numeric, 0),
        coalesce((u ->> 'break_delay_minutes')::numeric, 0),
        coalesce((u ->> 'emergency_delay_minutes')::numeric, 0),
        coalesce((u ->> 'workload_factor')::numeric, 1.0),
        (u ->> 'estimated_wait_minutes')::numeric,
        (u ->> 'estimated_consultation_at')::timestamptz,
        coalesce(u ->> 'model_version', 'historical-average-v1')
      );
    END LOOP;
  END IF;

  IF p_notifications IS NOT NULL AND jsonb_typeof(p_notifications) = 'array' THEN
    FOR n IN SELECT * FROM jsonb_array_elements(p_notifications)
    LOOP
      INSERT INTO notifications (
        patient_id, medi_relay_id, hospital_id, target_role,
        opd_registration_id, opd_dedup_key, category, title, body, is_urgent, is_read
      )
      VALUES (
        (n ->> 'patient_id')::uuid,
        n ->> 'medi_relay_id',
        p_hospital_id,
        'patient',
        (n ->> 'opd_registration_id')::uuid,
        n ->> 'dedup_key',
        'opd_queue',
        n ->> 'title',
        n ->> 'body',
        coalesce((n ->> 'is_urgent')::boolean, false),
        false
      )
      ON CONFLICT (opd_dedup_key) WHERE opd_dedup_key IS NOT NULL DO NOTHING;
    END LOOP;
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION register_opd_token_atomic(text, text, text, uuid, text, text, text, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION update_opd_registration_status(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION update_doctor_availability(uuid, text, text, integer, integer, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_opd_directory() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_patient_opd_registrations(text, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_hospital_opd_dashboard(text, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_doctor_queue_prediction_inputs(uuid, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION apply_doctor_queue_predictions(uuid, text, jsonb, jsonb) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 12. Enable Supabase Realtime Publication
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY[
      'opd_registrations',
      'doctor_availability',
      'notifications'
    ]
    LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = tbl
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I', tbl);
      END IF;
    END LOOP;
  END IF;
END
$$;
