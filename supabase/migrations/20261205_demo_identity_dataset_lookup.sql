-- ============================================================================
-- MediRelay Migration: Secure Lookup for Existing `demo_identity_dataset` Table
-- - Preserves RLS protection on `demo_identity_dataset` (no public SELECT policy)
-- - Matches 12-digit numbers whether stored with or without spaces/hyphens
-- ============================================================================

CREATE OR REPLACE FUNCTION lookup_demo_identity(p_identity_number text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw_trimmed text := trim(coalesce(p_identity_number, ''));
  digits text;
  rec record;
BEGIN
  IF raw_trimmed = '' OR raw_trimmed !~ '^[\d\s-]+$' THEN
    RETURN jsonb_build_object(
      'found', false,
      'invalid_format', true,
      'error', 'Invalid identity number. Enter 12 numeric digits (with optional spaces or hyphens).'
    );
  END IF;

  digits := regexp_replace(raw_trimmed, '[^0-9]', '', 'g');

  IF length(digits) <> 12 THEN
    RETURN jsonb_build_object(
      'found', false,
      'invalid_format', true,
      'error', 'Identity number must contain exactly 12 digits.'
    );
  END IF;

  SELECT
    d.id,
    d.demo_identity_number,
    d.full_name,
    d.date_of_birth,
    d.gender,
    d.address,
    d.phone_number
  INTO rec
  FROM demo_identity_dataset d
  WHERE regexp_replace(coalesce(d.demo_identity_number::text, ''), '[^0-9]', '', 'g') = digits
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'found', false,
      'invalid_format', false,
      'error', 'No matching demo identity record found. Please check the number and try again.'
    );
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'record', jsonb_build_object(
      'id', rec.id,
      'internal_patient_ref', 'DEMO-' || left(rec.id::text, 8),
      'masked_aadhaar', 'XXXX XXXX ' || substr(digits, 9, 4),
      'full_name', rec.full_name,
      'date_of_birth', rec.date_of_birth::text,
      'gender', rec.gender,
      'address', rec.address,
      'phone_number', rec.phone_number
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION lookup_demo_identity(text) TO anon, authenticated;
