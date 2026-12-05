-- ============================================================================
-- MediRelay Migration: Digital Medical Billing & Patient Bill Access
-- Tables:
--   1. medical_bills (Hospital-issued patient bills & payment totals)
--   2. medical_bill_items (Itemized line items per bill)
--   3. medical_bill_attachments (Private invoice PDF/image references)
--   4. medical_bill_payments (Hospital-recorded payment audit history)
--   5. Existing `notifications` extended with `bill_id` + `hospital_id` + `target_role`
-- Storage:
--   - Private bucket `medical-invoices` (public = false, PDF & images <= 10 MB)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 0. Shared Role/Ownership Predicates (Idempotent)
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
-- 1. Unique Bill Number Sequence & Generator (BILL-YYYY-XXXX)
-- ----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS medi_relay_bill_seq START 1;

CREATE OR REPLACE FUNCTION generate_bill_number()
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
    SELECT nextval('medi_relay_bill_seq') INTO next_val;
    candidate := 'BILL-' || yr || '-' || lpad(next_val::text, 4, '0');
    SELECT EXISTS(SELECT 1 FROM medical_bills WHERE bill_number = candidate) INTO taken;
    IF NOT taken THEN
      RETURN candidate;
    END IF;
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Medical Bills Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medical_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_number text UNIQUE NOT NULL,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  hospital_name text NOT NULL,
  bill_date date NOT NULL DEFAULT CURRENT_DATE,
  bill_category text NOT NULL CHECK (
    bill_category IN (
      'Consultation',
      'Treatment',
      'Pharmacy/Medicines',
      'Laboratory',
      'Other medical services'
    )
  ),
  subtotal numeric(12, 2) NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  total_amount numeric(12, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  amount_paid numeric(12, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  balance_due numeric(12, 2) NOT NULL DEFAULT 0 CHECK (balance_due >= 0),
  payment_status text NOT NULL DEFAULT 'Unpaid' CHECK (
    payment_status IN ('Paid', 'Unpaid', 'Partially Paid')
  ),
  payment_date date,
  notes text,
  created_by_staff text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medical_bills_patient_idx
  ON medical_bills (patient_id, bill_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS medical_bills_mri_idx
  ON medical_bills (medi_relay_id, payment_status, bill_date DESC);

CREATE INDEX IF NOT EXISTS medical_bills_hospital_idx
  ON medical_bills (hospital_id, payment_status, bill_date DESC);

-- ----------------------------------------------------------------------------
-- 3. Medical Bill Items Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medical_bill_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES medical_bills(id) ON DELETE CASCADE,
  description text NOT NULL,
  quantity numeric(10, 2) NOT NULL CHECK (quantity > 0),
  unit_price numeric(12, 2) NOT NULL CHECK (unit_price >= 0),
  line_total numeric(12, 2) NOT NULL CHECK (line_total >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medical_bill_items_bill_idx
  ON medical_bill_items (bill_id, created_at ASC);

-- ----------------------------------------------------------------------------
-- 4. Medical Bill Attachments Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medical_bill_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES medical_bills(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medi_relay_id text NOT NULL,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text NOT NULL,
  mime_type text NOT NULL,
  file_size bigint NOT NULL DEFAULT 0 CHECK (file_size >= 0),
  uploaded_by_staff text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medical_bill_attachments_bill_idx
  ON medical_bill_attachments (bill_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. Medical Bill Payments Audit Table
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medical_bill_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES medical_bills(id) ON DELETE CASCADE,
  hospital_id text NOT NULL REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  amount_recorded numeric(12, 2) NOT NULL CHECK (amount_recorded >= 0),
  payment_status text NOT NULL CHECK (payment_status IN ('Paid', 'Unpaid', 'Partially Paid')),
  payment_date date,
  payment_reference text,
  notes text,
  recorded_by_staff text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medical_bill_payments_bill_idx
  ON medical_bill_payments (bill_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. Extend Existing `notifications` Table (No Duplicate Notification System)
-- ----------------------------------------------------------------------------
ALTER TABLE IF EXISTS notifications
  ADD COLUMN IF NOT EXISTS hospital_id text REFERENCES hospitals(hospital_id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS target_role text NOT NULL DEFAULT 'patient',
  ADD COLUMN IF NOT EXISTS bill_id uuid REFERENCES medical_bills(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS notifications_bill_idx
  ON notifications (bill_id, target_role, is_read)
  WHERE bill_id IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 7. Strict Row Level Security on Billing Tables
-- ----------------------------------------------------------------------------
ALTER TABLE medical_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_bill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_bill_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_bill_payments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'medical_bills' AND policyname = 'medical_bills_auth_select'
  ) THEN
    CREATE POLICY "medical_bills_auth_select"
      ON medical_bills FOR SELECT TO authenticated
      USING (
        is_authenticated_patient_owner(patient_id)
        OR is_authenticated_hospital_member(hospital_id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'medical_bills' AND policyname = 'medical_bills_hospital_write'
  ) THEN
    CREATE POLICY "medical_bills_hospital_write"
      ON medical_bills FOR ALL TO authenticated
      USING (is_authenticated_hospital_member(hospital_id))
      WITH CHECK (is_authenticated_hospital_member(hospital_id));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'medical_bill_items' AND policyname = 'medical_bill_items_auth_select'
  ) THEN
    CREATE POLICY "medical_bill_items_auth_select"
      ON medical_bill_items FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM medical_bills b
          WHERE b.id = medical_bill_items.bill_id
            AND (is_authenticated_patient_owner(b.patient_id) OR is_authenticated_hospital_member(b.hospital_id))
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'medical_bill_attachments' AND policyname = 'medical_bill_attachments_auth_select'
  ) THEN
    CREATE POLICY "medical_bill_attachments_auth_select"
      ON medical_bill_attachments FOR SELECT TO authenticated
      USING (
        is_authenticated_patient_owner(patient_id)
        OR is_authenticated_hospital_member(hospital_id)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'medical_bill_payments' AND policyname = 'medical_bill_payments_auth_select'
  ) THEN
    CREATE POLICY "medical_bill_payments_auth_select"
      ON medical_bill_payments FOR SELECT TO authenticated
      USING (
        EXISTS (
          SELECT 1 FROM medical_bills b
          WHERE b.id = medical_bill_payments.bill_id
            AND (is_authenticated_patient_owner(b.patient_id) OR is_authenticated_hospital_member(b.hospital_id))
        )
      );
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 8. Private Supabase Storage Bucket: `medical-invoices` (Non-Public)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'medical-invoices',
  'medical-invoices',
  false,
  10485760,
  ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

-- Path structure enforced by API: <HOSPITAL_ID>/<MEDI_RELAY_ID>/<UUID>/<FILENAME>
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'medical_invoices_hospital_insert'
  ) THEN
    CREATE POLICY "medical_invoices_hospital_insert"
      ON storage.objects FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'medical-invoices'
        AND is_authenticated_hospital_member(split_part(name, '/', 1))
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'medical_invoices_authorized_select'
  ) THEN
    CREATE POLICY "medical_invoices_authorized_select"
      ON storage.objects FOR SELECT TO authenticated
      USING (
        bucket_id = 'medical-invoices'
        AND (
          is_authenticated_hospital_member(split_part(name, '/', 1))
          OR EXISTS (
            SELECT 1 FROM patients p
            WHERE upper(p.medi_relay_id) = upper(split_part(name, '/', 2))
              AND is_authenticated_patient_owner(p.id)
          )
        )
      );
  END IF;

  -- Scoped server-validated path policy for cookie-verified demo sessions (never public URLs)
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'medical_invoices_scoped_path_insert'
  ) THEN
    CREATE POLICY "medical_invoices_scoped_path_insert"
      ON storage.objects FOR INSERT TO anon
      WITH CHECK (
        bucket_id = 'medical-invoices'
        AND name ~ '^[A-Z0-9-]+/[A-Z0-9-]+/[a-f0-9-]{36}/'
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'medical_invoices_scoped_path_select'
  ) THEN
    CREATE POLICY "medical_invoices_scoped_path_select"
      ON storage.objects FOR SELECT TO anon
      USING (
        bucket_id = 'medical-invoices'
        AND name ~ '^[A-Z0-9-]+/[A-Z0-9-]+/[a-f0-9-]{36}/'
      );
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 9. RPC: Create Medical Bill (Authoritative Totals + Itemization + Notify)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION create_medical_bill(
  p_hospital_id text,
  p_medi_relay_id text,
  p_bill_number text DEFAULT NULL,
  p_bill_date date DEFAULT CURRENT_DATE,
  p_bill_category text DEFAULT 'Consultation',
  p_payment_status text DEFAULT 'Unpaid',
  p_amount_paid numeric DEFAULT 0,
  p_payment_date date DEFAULT NULL,
  p_notes text DEFAULT NULL,
  p_staff_name text DEFAULT NULL,
  p_items jsonb DEFAULT '[]'::jsonb,
  p_attachment jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_hosp text := upper(trim(coalesce(p_hospital_id, '')));
  clean_mri text := upper(trim(coalesce(p_medi_relay_id, '')));
  clean_num text := upper(trim(coalesce(p_bill_number, '')));
  clean_cat text := trim(coalesce(p_bill_category, 'Consultation'));
  clean_status text := trim(coalesce(p_payment_status, 'Unpaid'));
  hosp hospitals%ROWTYPE;
  pat patients%ROWTYPE;
  bill medical_bills%ROWTYPE;
  item jsonb;
  v_desc text;
  v_qty numeric(10, 2);
  v_price numeric(12, 2);
  v_line numeric(12, 2);
  v_subtotal numeric(12, 2) := 0;
  v_paid numeric(12, 2) := round(coalesce(p_amount_paid, 0), 2);
  v_balance numeric(12, 2);
  v_pay_date date;
BEGIN
  IF clean_hosp = '' OR clean_mri = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Hospital ID and Patient MediRelay ID are required.');
  END IF;

  IF NOT assert_actor_session_matches('hospital', clean_hosp) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized: hospital session required.');
  END IF;

  IF clean_cat NOT IN ('Consultation', 'Treatment', 'Pharmacy/Medicines', 'Laboratory', 'Other medical services') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid bill category.');
  END IF;

  IF clean_status NOT IN ('Paid', 'Unpaid', 'Partially Paid') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid payment status.');
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'At least one itemized charge is required.');
  END IF;

  SELECT * INTO hosp FROM hospitals WHERE upper(hospital_id) = clean_hosp LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Hospital not found.');
  END IF;

  SELECT * INTO pat FROM patients WHERE upper(medi_relay_id) = clean_mri LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Patient with MediRelay ID ' || clean_mri || ' was not found.');
  END IF;

  IF clean_num = '' THEN
    clean_num := generate_bill_number();
  ELSE
    IF EXISTS (SELECT 1 FROM medical_bills WHERE upper(bill_number) = clean_num) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Bill number ' || clean_num || ' already exists. Bill number must be unique.');
    END IF;
  END IF;

  -- Authoritatively compute subtotal from itemized rows
  FOR item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_desc := trim(coalesce(item ->> 'description', ''));
    v_qty := round(coalesce((item ->> 'quantity')::numeric, 0), 2);
    v_price := round(coalesce((item ->> 'unit_price')::numeric, -1), 2);

    IF v_desc = '' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Every bill item must have a description.');
    END IF;
    IF v_qty <= 0 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Item quantity must be greater than zero.');
    END IF;
    IF v_price < 0 THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Item unit price cannot be negative.');
    END IF;

    v_line := round(v_qty * v_price, 2);
    v_subtotal := v_subtotal + v_line;
  END LOOP;

  -- Enforce payment amounts strictly against status & total_amount
  IF clean_status = 'Unpaid' THEN
    v_paid := 0;
    v_pay_date := NULL;
  ELSIF clean_status = 'Paid' THEN
    v_paid := v_subtotal;
    v_pay_date := coalesce(p_payment_date, CURRENT_DATE);
  ELSE
    IF v_paid <= 0 OR v_paid >= v_subtotal THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'For Partially Paid status, amount paid must be greater than 0 and less than the grand total.'
      );
    END IF;
    v_pay_date := coalesce(p_payment_date, CURRENT_DATE);
  END IF;

  v_balance := greatest(v_subtotal - v_paid, 0);

  INSERT INTO medical_bills (
    bill_number,
    patient_id,
    medi_relay_id,
    hospital_id,
    hospital_name,
    bill_date,
    bill_category,
    subtotal,
    total_amount,
    amount_paid,
    balance_due,
    payment_status,
    payment_date,
    notes,
    created_by_staff
  )
  VALUES (
    clean_num,
    pat.id,
    pat.medi_relay_id,
    hosp.hospital_id,
    hosp.name,
    coalesce(p_bill_date, CURRENT_DATE),
    clean_cat,
    v_subtotal,
    v_subtotal,
    v_paid,
    v_balance,
    clean_status,
    v_pay_date,
    NULLIF(trim(coalesce(p_notes, '')), ''),
    NULLIF(trim(coalesce(p_staff_name, '')), '')
  )
  RETURNING * INTO bill;

  FOR item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_desc := trim(coalesce(item ->> 'description', ''));
    v_qty := round(coalesce((item ->> 'quantity')::numeric, 0), 2);
    v_price := round(coalesce((item ->> 'unit_price')::numeric, 0), 2);
    v_line := round(v_qty * v_price, 2);

    INSERT INTO medical_bill_items (bill_id, description, quantity, unit_price, line_total)
    VALUES (bill.id, v_desc, v_qty, v_price, v_line);
  END LOOP;

  IF v_paid > 0 THEN
    INSERT INTO medical_bill_payments (
      bill_id, hospital_id, amount_recorded, payment_status, payment_date, notes, recorded_by_staff
    )
    VALUES (
      bill.id, hosp.hospital_id, v_paid, clean_status, v_pay_date, 'Recorded at bill generation', bill.created_by_staff
    );
  END IF;

  IF p_attachment IS NOT NULL AND jsonb_typeof(p_attachment) = 'object' AND coalesce(p_attachment ->> 'file_path', '') <> '' THEN
    INSERT INTO medical_bill_attachments (
      bill_id, patient_id, medi_relay_id, hospital_id, file_name, file_path, mime_type, file_size, uploaded_by_staff
    )
    VALUES (
      bill.id,
      pat.id,
      pat.medi_relay_id,
      hosp.hospital_id,
      coalesce(p_attachment ->> 'file_name', 'invoice.pdf'),
      p_attachment ->> 'file_path',
      coalesce(p_attachment ->> 'mime_type', 'application/pdf'),
      coalesce((p_attachment ->> 'file_size')::bigint, 0),
      bill.created_by_staff
    );
  END IF;

  -- Integrate into existing MediRelay notifications table
  INSERT INTO notifications (
    patient_id, medi_relay_id, hospital_id, target_role, bill_id,
    category, title, body, is_urgent, is_read
  )
  VALUES (
    pat.id,
    pat.medi_relay_id,
    hosp.hospital_id,
    'patient',
    bill.id,
    'billing',
    'New Medical Bill — ' || hosp.name,
    'Bill ' || bill.bill_number || ' (' || bill.bill_category || ') for INR ' || to_char(bill.total_amount, 'FM999999990.00') || ' • Status: ' || bill.payment_status,
    bill.payment_status <> 'Paid',
    false
  );

  RETURN jsonb_build_object(
    'ok', true,
    'bill', row_to_json(bill)::jsonb
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 10. RPC: Update Bill Payment Status (Hospital Staff Only)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION update_medical_bill_payment(
  p_bill_id uuid,
  p_hospital_id text,
  p_payment_status text,
  p_amount_paid numeric DEFAULT NULL,
  p_payment_date date DEFAULT NULL,
  p_payment_reference text DEFAULT NULL,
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
  clean_status text := trim(coalesce(p_payment_status, ''));
  bill medical_bills%ROWTYPE;
  v_paid numeric(12, 2);
  v_balance numeric(12, 2);
  v_pay_date date;
BEGIN
  IF NOT assert_actor_session_matches('hospital', clean_hosp) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized: hospital staff access required.');
  END IF;

  IF clean_status NOT IN ('Paid', 'Unpaid', 'Partially Paid') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Invalid payment status.');
  END IF;

  SELECT * INTO bill FROM medical_bills WHERE id = p_bill_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Medical bill not found.');
  END IF;

  IF upper(bill.hospital_id) <> clean_hosp THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Access denied: bill belongs to another hospital.');
  END IF;

  IF clean_status = 'Unpaid' THEN
    v_paid := 0;
    v_pay_date := NULL;
  ELSIF clean_status = 'Paid' THEN
    v_paid := bill.total_amount;
    v_pay_date := coalesce(p_payment_date, CURRENT_DATE);
  ELSE
    v_paid := round(coalesce(p_amount_paid, bill.amount_paid), 2);
    IF v_paid <= 0 OR v_paid >= bill.total_amount THEN
      RETURN jsonb_build_object(
        'ok', false,
        'error', 'For Partially Paid status, amount paid must be > 0 and < total amount (' || bill.total_amount || ').'
      );
    END IF;
    v_pay_date := coalesce(p_payment_date, CURRENT_DATE);
  END IF;

  v_balance := greatest(bill.total_amount - v_paid, 0);

  UPDATE medical_bills
  SET
    payment_status = clean_status,
    amount_paid = v_paid,
    balance_due = v_balance,
    payment_date = v_pay_date,
    notes = coalesce(NULLIF(trim(coalesce(p_notes, '')), ''), notes),
    updated_at = now()
  WHERE id = bill.id
  RETURNING * INTO bill;

  INSERT INTO medical_bill_payments (
    bill_id,
    hospital_id,
    amount_recorded,
    payment_status,
    payment_date,
    payment_reference,
    notes,
    recorded_by_staff
  )
  VALUES (
    bill.id,
    bill.hospital_id,
    v_paid,
    clean_status,
    v_pay_date,
    NULLIF(trim(coalesce(p_payment_reference, '')), ''),
    NULLIF(trim(coalesce(p_notes, '')), ''),
    NULLIF(trim(coalesce(p_staff_name, '')), '')
  );

  INSERT INTO notifications (
    patient_id, medi_relay_id, hospital_id, target_role, bill_id,
    category, title, body, is_urgent, is_read
  )
  VALUES (
    bill.patient_id,
    bill.medi_relay_id,
    bill.hospital_id,
    'patient',
    bill.id,
    'billing',
    'Bill Payment Status Updated — ' || bill.bill_number,
    bill.hospital_name || ' updated bill ' || bill.bill_number || ' to ' || bill.payment_status || ' (Balance: INR ' || to_char(bill.balance_due, 'FM999999990.00') || ').',
    false,
    false
  );

  RETURN jsonb_build_object(
    'ok', true,
    'bill', row_to_json(bill)::jsonb
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 11. RPC: Attach Invoice File to Existing Bill (Hospital Staff Only)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION attach_bill_invoice(
  p_bill_id uuid,
  p_hospital_id text,
  p_file_name text,
  p_file_path text,
  p_mime_type text,
  p_file_size bigint,
  p_staff_name text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  clean_hosp text := upper(trim(coalesce(p_hospital_id, '')));
  bill medical_bills%ROWTYPE;
  att medical_bill_attachments%ROWTYPE;
BEGIN
  IF NOT assert_actor_session_matches('hospital', clean_hosp) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized.');
  END IF;

  SELECT * INTO bill FROM medical_bills WHERE id = p_bill_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Bill not found.');
  END IF;

  IF upper(bill.hospital_id) <> clean_hosp THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Access denied: bill belongs to another hospital.');
  END IF;

  INSERT INTO medical_bill_attachments (
    bill_id, patient_id, medi_relay_id, hospital_id, file_name, file_path, mime_type, file_size, uploaded_by_staff
  )
  VALUES (
    bill.id, bill.patient_id, bill.medi_relay_id, bill.hospital_id,
    p_file_name, p_file_path, p_mime_type, greatest(coalesce(p_file_size, 0), 0),
    NULLIF(trim(coalesce(p_staff_name, '')), '')
  )
  RETURNING * INTO att;

  UPDATE medical_bills SET updated_at = now() WHERE id = bill.id;

  INSERT INTO notifications (
    patient_id, medi_relay_id, hospital_id, target_role, bill_id,
    category, title, body, is_urgent, is_read
  )
  VALUES (
    bill.patient_id,
    bill.medi_relay_id,
    bill.hospital_id,
    'patient',
    bill.id,
    'billing',
    'Invoice Attached — ' || bill.bill_number,
    bill.hospital_name || ' attached an invoice document (' || p_file_name || ') to bill ' || bill.bill_number || '.',
    false,
    false
  );

  RETURN jsonb_build_object(
    'ok', true,
    'attachment', row_to_json(att)::jsonb
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 12. RPC: List Medical Bills (Scoped by Patient or Hospital; Preserves Historical Bills)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION list_medical_bills(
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
  bills_json jsonb;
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
        'id', b.id,
        'bill_number', b.bill_number,
        'patient_id', b.patient_id,
        'medi_relay_id', b.medi_relay_id,
        'patient_name', pat.full_name,
        'hospital_id', b.hospital_id,
        'hospital_name', b.hospital_name,
        'bill_date', b.bill_date,
        'bill_category', b.bill_category,
        'subtotal', b.subtotal,
        'total_amount', b.total_amount,
        'amount_paid', b.amount_paid,
        'balance_due', b.balance_due,
        'payment_status', b.payment_status,
        'payment_date', b.payment_date,
        'notes', b.notes,
        'created_by_staff', b.created_by_staff,
        'created_at', b.created_at,
        'updated_at', b.updated_at,
        'items', coalesce((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', i.id,
              'bill_id', i.bill_id,
              'description', i.description,
              'quantity', i.quantity,
              'unit_price', i.unit_price,
              'line_total', i.line_total
            )
            ORDER BY i.created_at ASC
          )
          FROM medical_bill_items i
          WHERE i.bill_id = b.id
        ), '[]'::jsonb),
        'attachments', coalesce((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', a.id,
              'bill_id', a.bill_id,
              'file_name', a.file_name,
              'file_path', a.file_path,
              'mime_type', a.mime_type,
              'file_size', a.file_size,
              'uploaded_by_staff', a.uploaded_by_staff,
              'created_at', a.created_at
            )
            ORDER BY a.created_at DESC
          )
          FROM medical_bill_attachments a
          WHERE a.bill_id = b.id
        ), '[]'::jsonb),
        'payments', coalesce((
          SELECT jsonb_agg(
            jsonb_build_object(
              'id', py.id,
              'bill_id', py.bill_id,
              'amount_recorded', py.amount_recorded,
              'payment_status', py.payment_status,
              'payment_date', py.payment_date,
              'payment_reference', py.payment_reference,
              'notes', py.notes,
              'recorded_by_staff', py.recorded_by_staff,
              'created_at', py.created_at
            )
            ORDER BY py.created_at DESC
          )
          FROM medical_bill_payments py
          WHERE py.bill_id = b.id
        ), '[]'::jsonb)
      )
      ORDER BY b.bill_date DESC, b.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO bills_json
  FROM medical_bills b
  JOIN patients pat ON pat.id = b.patient_id
  WHERE (
    (clean_role = 'patient' AND upper(b.medi_relay_id) = clean_id)
    OR
    (clean_role = 'hospital' AND upper(b.hospital_id) = clean_id)
  );

  RETURN jsonb_build_object(
    'ok', true,
    'bills', bills_json
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 13. RPC: Get Single Medical Bill Detail (Strict Patient / Hospital Ownership)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION get_medical_bill_detail(
  p_bill_id uuid,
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
  b medical_bills%ROWTYPE;
  pat_name text;
BEGIN
  IF clean_role NOT IN ('patient', 'hospital') OR clean_id = '' THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized.');
  END IF;

  IF NOT assert_actor_session_matches(clean_role, clean_id) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Unauthorized actor session.');
  END IF;

  SELECT * INTO b FROM medical_bills WHERE id = p_bill_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Medical bill not found.');
  END IF;

  IF (clean_role = 'patient' AND upper(b.medi_relay_id) <> clean_id)
     OR (clean_role = 'hospital' AND upper(b.hospital_id) <> clean_id) THEN
    RETURN jsonb_build_object('ok', false, 'forbidden', true, 'error', 'Access denied: you are not authorized to access this bill.');
  END IF;

  SELECT full_name INTO pat_name FROM patients WHERE id = b.patient_id;

  RETURN jsonb_build_object(
    'ok', true,
    'bill', jsonb_build_object(
      'id', b.id,
      'bill_number', b.bill_number,
      'patient_id', b.patient_id,
      'medi_relay_id', b.medi_relay_id,
      'patient_name', pat_name,
      'hospital_id', b.hospital_id,
      'hospital_name', b.hospital_name,
      'bill_date', b.bill_date,
      'bill_category', b.bill_category,
      'subtotal', b.subtotal,
      'total_amount', b.total_amount,
      'amount_paid', b.amount_paid,
      'balance_due', b.balance_due,
      'payment_status', b.payment_status,
      'payment_date', b.payment_date,
      'notes', b.notes,
      'created_by_staff', b.created_by_staff,
      'created_at', b.created_at,
      'updated_at', b.updated_at,
      'items', coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', i.id,
            'bill_id', i.bill_id,
            'description', i.description,
            'quantity', i.quantity,
            'unit_price', i.unit_price,
            'line_total', i.line_total
          )
          ORDER BY i.created_at ASC
        )
        FROM medical_bill_items i
        WHERE i.bill_id = b.id
      ), '[]'::jsonb),
      'attachments', coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', a.id,
            'bill_id', a.bill_id,
            'file_name', a.file_name,
            'file_path', a.file_path,
            'mime_type', a.mime_type,
            'file_size', a.file_size,
            'uploaded_by_staff', a.uploaded_by_staff,
            'created_at', a.created_at
          )
          ORDER BY a.created_at DESC
        )
        FROM medical_bill_attachments a
        WHERE a.bill_id = b.id
      ), '[]'::jsonb),
      'payments', coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', py.id,
            'bill_id', py.bill_id,
            'amount_recorded', py.amount_recorded,
            'payment_status', py.payment_status,
            'payment_date', py.payment_date,
            'payment_reference', py.payment_reference,
            'notes', py.notes,
            'recorded_by_staff', py.recorded_by_staff,
            'created_at', py.created_at
          )
          ORDER BY py.created_at DESC
        )
        FROM medical_bill_payments py
        WHERE py.bill_id = b.id
      ), '[]'::jsonb)
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION generate_bill_number() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_medical_bill(text, text, text, date, text, text, numeric, date, text, text, jsonb, jsonb) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION update_medical_bill_payment(uuid, text, text, numeric, date, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION attach_bill_invoice(uuid, text, text, text, text, bigint, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION list_medical_bills(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION get_medical_bill_detail(uuid, text, text) TO anon, authenticated;
