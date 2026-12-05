-- ============================================================================
-- MediRelay Migration: Add API Key & Synced Patient IDs to Hospital Integrations
-- ============================================================================

ALTER TABLE IF EXISTS hospital_integrations
  ADD COLUMN IF NOT EXISTS api_key text,
  ADD COLUMN IF NOT EXISTS api_key_masked text,
  ADD COLUMN IF NOT EXISTS synced_patient_ids text[] DEFAULT '{}';
