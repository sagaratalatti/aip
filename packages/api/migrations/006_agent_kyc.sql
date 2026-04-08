-- 006: Agent KYC table
-- Know Your Agent verification records

CREATE TABLE IF NOT EXISTS agent_kyc (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint       TEXT NOT NULL UNIQUE REFERENCES agents(fingerprint),
  kyc_level         SMALLINT NOT NULL DEFAULT 0,  -- 0=none, 1=basic, 2=enhanced, 3=institutional
  status            TEXT NOT NULL DEFAULT 'none',  -- none, pending, verified, revoked, expired
  verification_data JSONB,
  verified_at       TIMESTAMPTZ,
  expires_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_kyc_fingerprint ON agent_kyc (fingerprint);
CREATE INDEX idx_agent_kyc_status ON agent_kyc (status);
CREATE INDEX idx_agent_kyc_expires ON agent_kyc (expires_at) WHERE expires_at IS NOT NULL;

ALTER TABLE agent_kyc ENABLE ROW LEVEL SECURITY;

CREATE POLICY agent_kyc_read_all ON agent_kyc
  FOR SELECT USING (true);

CREATE POLICY agent_kyc_service ON agent_kyc
  FOR ALL USING (true);

CREATE TRIGGER agent_kyc_updated_at
  BEFORE UPDATE ON agent_kyc
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
