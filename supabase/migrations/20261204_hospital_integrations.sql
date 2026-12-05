-- ============================================================================
-- MediRelay Migration: Independent Hospital HMS API Integration Connectors
-- Each hospital connects independently to its own HMS/LIMS via MediRelay's
-- API Integration Connector. Hospitals are never connected directly to each other.
-- ============================================================================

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

ALTER TABLE hospital_integrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hospital_integrations_all" ON hospital_integrations;
CREATE POLICY "hospital_integrations_all"
  ON hospital_integrations
  FOR ALL
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);
