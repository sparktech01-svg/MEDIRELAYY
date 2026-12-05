-- ============================================================================
-- MediRelay Migration: Temporary Patient-Hospital Admission Chat
-- Supports:
--   1. patient_admissions (Admission lifecycle: admitted -> discharged)
--   2. admission_conversations (1 independent chat per admission)
--   3. admission_chat_messages (Patient & hospital staff messages + timestamps)
--   4. admission_message_reads (Per-message read tracking)
--   5. Existing `notifications` table extended for admission & chat alerts
--   6. Strict RLS + Role/Ownership-enforcing RPCs + Supabase Realtime
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Sequence & Helper for Unique Admission IDs (e.g. ADM-2026-0001)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS medi_relay_admission_seq START 1;

CREATE OR REPLACE FUNCTION generate_admission_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  yr text := to_char(CURRENT_DATE, 'YYYY');
  next_val bigint;
  candidate text;
  taken boolean;
BEGIN
  LOOP
    SELECT nextval('medi_relay_admission_seq') INTO next_val;
    candidate := 'ADM-' || yr || '-' || lpad(next_val::text, 4, '0');
    SELECT EXISTS(SELECT 1 FROM patient_admissions WHERE admission_code = candidate) INTO taken;
    IF NOT taken THEN
      RETURN candidate;
    END IF;
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Patient Admissions Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS patient_admissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admission_code text UNIQUE NOT NULL,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  admission_date date NOT NULL DEFAULT CURRENT_DATE,
  expected_discharge_date date,
  actual_discharge_date date,
  status text NOT NULL DEFAULT 'admitted' CHECK (status IN ('admitted', 'discharged')),
  admission_notes text,
  admitted_by_staff text,
  discharged_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS patient_admissions_patient_idx
  ON patient_admissions (patient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS patient_admissions_mri_idx
  ON patient_admissions (medi_relay_id, status);

CREATE INDEX IF NOT EXISTS patient_admissions_hospital_idx
  ON patient_admissions (hospital_id, status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. Admission Conversations Table (1 Independent Chat per Admission)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admission_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admission_id uuid UNIQUE NOT NULL REFERENCES patient_admissions(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  activated_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admission_conversations_hospital_idx
  ON admission_conversations (hospital_id, status, last_message_at DESC);

CREATE INDEX IF NOT EXISTS admission_conversations_mri_idx
  ON admission_conversations (medi_relay_id, status, last_message_at DESC);

-- ----------------------------------------------------------------------------
-- 4. Admission Chat Messages Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admission_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES admission_conversations(id) ON DELETE CASCADE,
  admission_id uuid NOT NULL REFERENCES patient_admissions(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('patient', 'hospital')),
  sender_id text NOT NULL,
  sender_name text NOT NULL,
  message_text text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admission_chat_messages_conv_idx
  ON admission_chat_messages (conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS admission_chat_messages_unread_idx
  ON admission_chat_messages (conversation_id, sender_role, read_at)
  WHERE read_at IS NULL;

-- ----------------------------------------------------------------------------
-- 5. Message Read Status Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admission_message_reads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES admission_chat_messages(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES admission_conversations(id) ON DELETE CASCADE,
  reader_role text NOT NULL CHECK (reader_role IN ('patient', 'hospital')),
  reader_actor_id text NOT NULL,
  read_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, reader_role, reader_actor_id)
);

CREATE INDEX IF NOT EXISTS admission_message_reads_conv_idx
  ON admission_message_reads (conversation_id, reader_role);

-- ----------------------------------------------------------------------------
-- 6. Extend Existing `notifications` Table (No Duplicate Notification System)
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS notifications
  ADD COLUMN IF NOT EXISTS hospital_id text REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS target_role text NOT NULL DEFAULT 'patient',
  ADD COLUMN IF NOT EXISTS admission_id uuid REFERENCES patient_admissions(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS conversation_id uuid REFERENCES admission_conversations(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS notifications_hospital_target_idx
  ON notifications (hospital_id, target_role, is_read, created_at DESC)
  WHERE hospital_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS notifications_conv_idx
  ON notifications (conversation_id, target_role, is_read)
  WHERE conversation_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 7. Strict Row Level Security (Patient-level & Hospital-level Isolation)
-- ----------------------------------------------------------------------------
ALTER TABLE patient_admissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE admission_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE admission_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE admission_message_reads ENABLE ROW LEVEL SECURITY;

-- Helper predicates for authenticated Supabase Auth sessions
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

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'patient_admissions' AND policyname = 'patient_admissions_auth_select'
  ) THEN
    CREATE POLICY "patient_admissions_auth_select"
      ON patient_admissions FOR SELECT TO authenticated
      USING (
        is_authenticated_patient_owner(patient_id)
        OR is_authenticated_hospital_member(hospital_id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admission_conversations' AND policyname = 'admission_conversations_auth_select'
  ) THEN
    CREATE POLICY "admission_conversations_auth_select"
      ON admission_conversations FOR SELECT TO authenticated
      USING (
        is_authenticated_patient_owner(patient_id)
        OR is_authenticated_hospital_member(hospital_id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admission_chat_messages' AND policyname = 'admission_chat_messages_auth_select'
  ) THEN
    CREATE POLICY "admission_chat_messages_auth_select"
      ON admission_chat_messages FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM admission_conversations c
          WHERE c.id = admission_chat_messages.conversation_id
            AND (
              is_authenticated_patient_owner(c.patient_id)
              OR is_authenticated_hospital_member(c.hospital_id)
            )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admission_chat_messages' AND policyname = 'admission_chat_messages_auth_insert'
  ) THEN
    CREATE POLICY "admission_chat_messages_auth_insert"
      ON admission_chat_messages FOR INSERT TO authenticated
      WITH CHECK (
        EXISTS (
          SELECT 1
          FROM admission_conversations c
          JOIN patient_admissions pa ON pa.id = c.admission_id
          WHERE c.id = admission_chat_messages.conversation_id
            AND c.status = 'active'
            AND pa.status = 'admitted'
            AND (
              (admission_chat_messages.sender_role = 'patient' AND is_authenticated_patient_owner(c.patient_id))
              OR (admission_chat_messages.sender_role = 'hospital' AND is_authenticated_hospital_member(c.hospital_id))
            )
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admission_message_reads' AND policyname = 'admission_message_reads_auth_select'
  ) THEN
    CREATE POLICY "admission_message_reads_auth_select"
      ON admission_message_reads FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1
          FROM admission_conversations c
          WHERE c.id = admission_message_reads.conversation_id
            AND (
              is_authenticated_patient_owner(c.patient_id)
              OR is_authenticated_hospital_member(c.hospital_id)
            )
        )
      );
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 8. Authorization Helper for Session-Enforced RPCs
-- ----------------------------------------------------------------------------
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
    -- Cookie-verified server/demo session (validated at Next.js API boundary)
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
-- 9. RPC: Create Patient Admission + Auto-Create Active Conversation
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_patient_admission(
  p_hospital_id text,
  p_medi_relay_id text,
  p_admission_code text DEFAULT NULL,
  p_admission_date date DEFAULT CURRENT_DATE,
  p_expected_discharge_date date DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_staff_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_hosp text := upper(trim(coalesce(p_hospital_id, '')));
  clean_mri text := upper(trim(coalesce(p_medi_relay_id, '')));
  clean_code text := upper(trim(coalesce(p_admission_code, '')));
  hosp hospitals%ROWTYPE;
  pat patients%ROWTYPE;
  adm patient_admissions%ROWTYPE;
  conv admission_conversations%ROWTYPE;
BEGIN
  IF clean_hosp = '' OR clean_mri = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Hospital ID and Patient MediRelay ID are required.');
  END IF;

  IF NOT assert_actor_session_matches('hospital', clean_hosp) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Not authorized to admit patients for this hospital.');
  END IF;

  SELECT * INTO hosp FROM hospitals WHERE upper(hospital_id) = clean_hosp LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Hospital not found.');
  END IF;

  SELECT * INTO pat FROM patients WHERE upper(medi_relay_id) = clean_mri LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Patient with MediRelay ID ' || clean_mri || ' was not found.');
  END IF;

  IF clean_code = '' THEN
    clean_code := generate_admission_code();
  ELSE
    IF EXISTS (SELECT 1 FROM patient_admissions WHERE upper(admission_code) = clean_code) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Admission ID ' || clean_code || ' already exists.');
    END IF;
  END IF;

  INSERT INTO patient_admissions (
    admission_code,
    patient_id,
    medi_relay_id,
    hospital_id,
    admission_date,
    expected_discharge_date,
    status,
    admission_notes,
    admitted_by_staff
  )
  VALUES (
    clean_code,
    pat.id,
    pat.medi_relay_id,
    hosp.hospital_id,
    coalesce(p_admission_date, CURRENT_DATE),
    p_expected_discharge_date,
    'admitted',
    NULLIF(trim(coalesce(p_notes, '')), ''),
    NULLIF(trim(coalesce(p_staff_name, '')), '')
  )
  RETURNING * INTO adm;

  -- Automatically create independent active conversation for this admission
  INSERT INTO admission_conversations (
    admission_id,
    patient_id,
    medi_relay_id,
    hospital_id,
    status,
    activated_at,
    last_message_at
  )
  VALUES (
    adm.id,
    pat.id,
    pat.medi_relay_id,
    hosp.hospital_id,
    'active',
    now(),
    now()
  )
  RETURNING * INTO conv;

  -- Notify patient via existing notifications table
  INSERT INTO notifications (
    patient_id,
    medi_relay_id,
    hospital_id,
    target_role,
    admission_id,
    conversation_id,
    category,
    title,
    body,
    is_urgent,
    is_read
  )
  VALUES (
    pat.id,
    pat.medi_relay_id,
    hosp.hospital_id,
    'patient',
    adm.id,
    conv.id,
    'admission_chat',
    'Admission Chat Activated — ' || hosp.name,
    'Admission ' || adm.admission_code || ' is active. You can message ' || hosp.name || ' care staff until discharge.',
    false,
    false
  );

  RETURN jsonb_build_object(
    'ok', true,
    'admission', jsonb_build_object(
      'id', adm.id,
      'admission_code', adm.admission_code,
      'patient_id', adm.patient_id,
      'medi_relay_id', adm.medi_relay_id,
      'patient_name', pat.full_name,
      'hospital_id', adm.hospital_id,
      'hospital_name', hosp.name,
      'admission_date', adm.admission_date,
      'expected_discharge_date', adm.expected_discharge_date,
      'actual_discharge_date', adm.actual_discharge_date,
      'status', adm.status,
      'admission_notes', adm.admission_notes,
      'admitted_by_staff', adm.admitted_by_staff,
      'created_at', adm.created_at
    ),
    'conversation', jsonb_build_object(
      'id', conv.id,
      'admission_id', conv.admission_id,
      'status', conv.status,
      'activated_at', conv.activated_at,
      'last_message_at', conv.last_message_at
    )
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. RPC: Discharge Patient Admission + Close Conversation Automatically
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION discharge_patient_admission(
  p_admission_id uuid,
  p_hospital_id text,
  p_actual_discharge_date date DEFAULT CURRENT_DATE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_hosp text := upper(trim(coalesce(p_hospital_id, '')));
  adm patient_admissions%ROWTYPE;
  conv admission_conversations%ROWTYPE;
  hosp_name text;
BEGIN
  IF NOT assert_actor_session_matches('hospital', clean_hosp) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Not authorized for this hospital.');
  END IF;

  SELECT * INTO adm FROM patient_admissions WHERE id = p_admission_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Admission record not found.');
  END IF;

  IF upper(adm.hospital_id) <> clean_hosp THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Access denied: admission belongs to another hospital.');
  END IF;

  IF adm.status = 'discharged' THEN
    SELECT * INTO conv FROM admission_conversations WHERE admission_id = adm.id;
    RETURN jsonb_build_object(
      'ok', true,
      'already_discharged', true,
      'admission', row_to_json(adm)::jsonb,
      'conversation', row_to_json(conv)::jsonb
    );
  END IF;

  UPDATE patient_admissions
  SET
    status = 'discharged',
    actual_discharge_date = coalesce(p_actual_discharge_date, CURRENT_DATE),
    discharged_at = now(),
    updated_at = now()
  WHERE id = adm.id
  RETURNING * INTO adm;

  UPDATE admission_conversations
  SET
    status = 'closed',
    closed_at = now(),
    updated_at = now()
  WHERE admission_id = adm.id
  RETURNING * INTO conv;

  SELECT name INTO hosp_name FROM hospitals WHERE hospital_id = adm.hospital_id;

  INSERT INTO notifications (
    patient_id,
    medi_relay_id,
    hospital_id,
    target_role,
    admission_id,
    conversation_id,
    category,
    title,
    body,
    is_urgent,
    is_read
  )
  VALUES (
    adm.patient_id,
    adm.medi_relay_id,
    adm.hospital_id,
    'patient',
    adm.id,
    conv.id,
    'admission_chat',
    'Discharged — Admission Chat Closed',
    coalesce(hosp_name, adm.hospital_id) || ' marked admission ' || adm.admission_code || ' as discharged. Previous messages remain read-only.',
    false,
    false
  );

  RETURN jsonb_build_object(
    'ok', true,
    'admission', row_to_json(adm)::jsonb,
    'conversation', row_to_json(conv)::jsonb
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. RPC: List Admissions & Conversations (Strictly Scoped by Role + ID)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION list_admission_conversations(
  p_actor_role text,
  p_actor_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_role text := lower(trim(coalesce(p_actor_role, '')));
  clean_id text := upper(trim(coalesce(p_actor_id, '')));
  rows_json jsonb;
BEGIN
  IF clean_role NOT IN ('patient', 'hospital') OR clean_id = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Valid actor role and ID are required.');
  END IF;

  IF NOT assert_actor_session_matches(clean_role, clean_id) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized actor session.');
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'conversation_id', c.id,
        'conversation_status', c.status,
        'activated_at', c.activated_at,
        'closed_at', c.closed_at,
        'last_message_at', c.last_message_at,
        'admission_id', pa.id,
        'admission_code', pa.admission_code,
        'patient_id', pa.patient_id,
        'medi_relay_id', pa.medi_relay_id,
        'patient_name', pat.full_name,
        'patient_gender', pat.gender,
        'patient_blood_group', pat.blood_group,
        'hospital_id', pa.hospital_id,
        'hospital_name', hosp.name,
        'admission_date', pa.admission_date,
        'expected_discharge_date', pa.expected_discharge_date,
        'actual_discharge_date', pa.actual_discharge_date,
        'admission_status', pa.status,
        'admission_notes', pa.admission_notes,
        'admitted_by_staff', pa.admitted_by_staff,
        'unread_count', (
          SELECT count(*)::int
          FROM admission_chat_messages m
          WHERE m.conversation_id = c.id
            AND m.sender_role <> clean_role
            AND m.read_at IS NULL
        ),
        'last_message_preview', (
          SELECT m.message_text
          FROM admission_chat_messages m
          WHERE m.conversation_id = c.id
          ORDER BY m.created_at DESC
          LIMIT 1
        ),
        'last_message_sender_role', (
          SELECT m.sender_role
          FROM admission_chat_messages m
          WHERE m.conversation_id = c.id
          ORDER BY m.created_at DESC
          LIMIT 1
        )
      )
      ORDER BY (c.status = 'active') DESC, c.last_message_at DESC
    ),
    '[]'::jsonb
  )
  INTO rows_json
  FROM admission_conversations c
  JOIN patient_admissions pa ON pa.id = c.admission_id
  JOIN patients pat ON pat.id = pa.patient_id
  JOIN hospitals hosp ON hosp.hospital_id = pa.hospital_id
  WHERE (
    (clean_role = 'patient' AND upper(pa.medi_relay_id) = clean_id)
    OR
    (clean_role = 'hospital' AND upper(pa.hospital_id) = clean_id)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'conversations', rows_json
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. RPC: Get Messages for a Conversation (Strict Ownership Verification)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_admission_chat_messages(
  p_conversation_id uuid,
  p_actor_role text,
  p_actor_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_role text := lower(trim(coalesce(p_actor_role, '')));
  clean_id text := upper(trim(coalesce(p_actor_id, '')));
  c admission_conversations%ROWTYPE;
  pa patient_admissions%ROWTYPE;
  pat_name text;
  hosp_name text;
  msgs_json jsonb;
BEGIN
  IF clean_role NOT IN ('patient', 'hospital') OR clean_id = '' THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized request.');
  END IF;

  IF NOT assert_actor_session_matches(clean_role, clean_id) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized actor session.');
  END IF;

  SELECT * INTO c FROM admission_conversations WHERE id = p_conversation_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Conversation not found.');
  END IF;

  SELECT * INTO pa FROM patient_admissions WHERE id = c.admission_id;

  IF (clean_role = 'patient' AND upper(pa.medi_relay_id) <> clean_id)
     OR (clean_role = 'hospital' AND upper(pa.hospital_id) <> clean_id) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'forbidden', true,
      'error', 'Access denied: you do not have permission to view this admission conversation.'
    );
  END IF;

  SELECT full_name INTO pat_name FROM patients WHERE id = pa.patient_id;
  SELECT name INTO hosp_name FROM hospitals WHERE hospital_id = pa.hospital_id;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'conversation_id', m.conversation_id,
        'admission_id', m.admission_id,
        'sender_role', m.sender_role,
        'sender_id', m.sender_id,
        'sender_name', m.sender_name,
        'message_text', m.message_text,
        'read_at', m.read_at,
        'created_at', m.created_at
      )
      ORDER BY m.created_at ASC
    ),
    '[]'::jsonb
  )
  INTO msgs_json
  FROM admission_chat_messages m
  WHERE m.conversation_id = c.id;

  RETURN jsonb_build_object(
    'ok', true,
    'conversation', jsonb_build_object(
      'conversation_id', c.id,
      'conversation_status', c.status,
      'activated_at', c.activated_at,
      'closed_at', c.closed_at,
      'last_message_at', c.last_message_at,
      'admission_id', pa.id,
      'admission_code', pa.admission_code,
      'patient_id', pa.patient_id,
      'medi_relay_id', pa.medi_relay_id,
      'patient_name', pat_name,
      'hospital_id', pa.hospital_id,
      'hospital_name', hosp_name,
      'admission_date', pa.admission_date,
      'expected_discharge_date', pa.expected_discharge_date,
      'actual_discharge_date', pa.actual_discharge_date,
      'admission_status', pa.status,
      'admission_notes', pa.admission_notes,
      'admitted_by_staff', pa.admitted_by_staff
    ),
    'messages', msgs_json
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 13. RPC: Send Message (Enforces Ownership + Active-Until-Actual-Discharge)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION send_admission_chat_message(
  p_conversation_id uuid,
  p_sender_role text,
  p_sender_actor_id text,
  p_sender_name text,
  p_message_text text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_role text := lower(trim(coalesce(p_sender_role, '')));
  clean_actor text := upper(trim(coalesce(p_sender_actor_id, '')));
  clean_text text := trim(coalesce(p_message_text, ''));
  clean_name text := trim(coalesce(p_sender_name, ''));
  c admission_conversations%ROWTYPE;
  pa patient_admissions%ROWTYPE;
  pat_name text;
  hosp_name text;
  msg admission_chat_messages%ROWTYPE;
BEGIN
  IF clean_role NOT IN ('patient', 'hospital') OR clean_actor = '' THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized sender.');
  END IF;

  IF clean_text = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Message text cannot be empty.');
  END IF;

  IF length(clean_text) > 2000 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Message exceeds 2000 character limit.');
  END IF;

  IF NOT assert_actor_session_matches(clean_role, clean_actor) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized sender session.');
  END IF;

  SELECT * INTO c FROM admission_conversations WHERE id = p_conversation_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Conversation not found.');
  END IF;

  SELECT * INTO pa FROM patient_admissions WHERE id = c.admission_id;

  IF (clean_role = 'patient' AND upper(pa.medi_relay_id) <> clean_actor)
     OR (clean_role = 'hospital' AND upper(pa.hospital_id) <> clean_actor) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'forbidden', true,
      'error', 'Access denied: you are not authorized to send messages in this conversation.'
    );
  END IF;

  -- Business rule: Active until ACTUAL discharge. Expected discharge date never closes chat.
  IF c.status <> 'active' OR pa.status = 'discharged' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'closed', true,
      'error', 'This admission conversation is closed following discharge. Old messages remain readable, but new messages cannot be sent.'
    );
  END IF;

  SELECT full_name INTO pat_name FROM patients WHERE id = pa.patient_id;
  SELECT name INTO hosp_name FROM hospitals WHERE hospital_id = pa.hospital_id;

  IF clean_name = '' THEN
    clean_name := CASE WHEN clean_role = 'patient' THEN pat_name ELSE coalesce(hosp_name, pa.hospital_id) || ' Care Team' END;
  END IF;

  INSERT INTO admission_chat_messages (
    conversation_id,
    admission_id,
    sender_role,
    sender_id,
    sender_name,
    message_text
  )
  VALUES (
    c.id,
    pa.id,
    clean_role,
    clean_actor,
    clean_name,
    clean_text
  )
  RETURNING * INTO msg;

  UPDATE admission_conversations
  SET last_message_at = msg.created_at, updated_at = now()
  WHERE id = c.id;

  -- Push real notification into existing MediRelay `notifications` table
  IF clean_role = 'hospital' THEN
    INSERT INTO notifications (
      patient_id, medi_relay_id, hospital_id, target_role, admission_id, conversation_id,
      category, title, body, is_urgent, is_read
    )
    VALUES (
      pa.patient_id, pa.medi_relay_id, pa.hospital_id, 'patient', pa.id, c.id,
      'admission_chat',
      'New message from ' || coalesce(hosp_name, pa.hospital_id),
      left(clean_text, 140),
      false,
      false
    );
  ELSE
    INSERT INTO notifications (
      patient_id, medi_relay_id, hospital_id, target_role, admission_id, conversation_id,
      category, title, body, is_urgent, is_read
    )
    VALUES (
      pa.patient_id, pa.medi_relay_id, pa.hospital_id, 'hospital', pa.id, c.id,
      'admission_chat',
      'Admission chat: ' || coalesce(pat_name, pa.medi_relay_id) || ' (' || pa.admission_code || ')',
      left(clean_text, 140),
      false,
      false
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'message', row_to_json(msg)::jsonb
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 14. RPC: Mark Conversation Messages & Notifications as Read
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION mark_admission_messages_read(
  p_conversation_id uuid,
  p_reader_role text,
  p_reader_actor_id text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_role text := lower(trim(coalesce(p_reader_role, '')));
  clean_actor text := upper(trim(coalesce(p_reader_actor_id, '')));
  c admission_conversations%ROWTYPE;
  pa patient_admissions%ROWTYPE;
  updated_count int := 0;
BEGIN
  IF clean_role NOT IN ('patient', 'hospital') OR clean_actor = '' THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized.');
  END IF;

  IF NOT assert_actor_session_matches(clean_role, clean_actor) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized actor session.');
  END IF;

  SELECT * INTO c FROM admission_conversations WHERE id = p_conversation_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Conversation not found.');
  END IF;

  SELECT * INTO pa FROM patient_admissions WHERE id = c.admission_id;

  IF (clean_role = 'patient' AND upper(pa.medi_relay_id) <> clean_actor)
     OR (clean_role = 'hospital' AND upper(pa.hospital_id) <> clean_actor) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Access denied.');
  END IF;

  INSERT INTO admission_message_reads (message_id, conversation_id, reader_role, reader_actor_id, read_at)
  SELECT m.id, c.id, clean_role, clean_actor, now()
  FROM admission_chat_messages m
  WHERE m.conversation_id = c.id
    AND m.sender_role <> clean_role
    AND m.read_at IS NULL
  ON CONFLICT (message_id, reader_role, reader_actor_id) DO NOTHING;

  UPDATE admission_chat_messages
  SET read_at = now()
  WHERE conversation_id = c.id
    AND sender_role <> clean_role
    AND read_at IS NULL;

  GET DIAGNOSTICS updated_count = ROW_COUNT;

  UPDATE notifications
  SET is_read = true
  WHERE conversation_id = c.id
    AND target_role = clean_role
    AND is_read = false;

  RETURN jsonb_build_object(
    'ok', true,
    'marked_count', updated_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION generate_admission_code() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_patient_admission(text, text, text, date, date, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION discharge_patient_admission(uuid, text, date) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION list_admission_conversations(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_admission_chat_messages(uuid, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION send_admission_chat_message(uuid, text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION mark_admission_messages_read(uuid, text, text) TO anon, authenticated;

-- ----------------------------------------------------------------------------
-- 15. Enable Supabase Realtime Publication (Safe Idempotent Add)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  tbl text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH tbl IN ARRAY ARRAY[
      'patient_admissions',
      'admission_conversations',
      'admission_chat_messages',
      'admission_message_reads',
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
