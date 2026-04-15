-- 009: KYC verification tracking, scoring, and staking
-- Tracks per-agent verification status, proof hashes, and stake records

-- Add KYC columns to agents table
ALTER TABLE agents
  ADD COLUMN kyc_score     SMALLINT NOT NULL DEFAULT 0,
  ADD COLUMN kyc_level     SMALLINT NOT NULL DEFAULT 0;

CREATE INDEX idx_agents_kyc_level ON agents (kyc_level);
CREATE INDEX idx_agents_kyc_score ON agents (kyc_score DESC);

-- Per-agent verification records
CREATE TABLE IF NOT EXISTS kyc_verifications (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint         TEXT NOT NULL REFERENCES agents(fingerprint),
  verification_type   SMALLINT NOT NULL,
  verified            BOOLEAN NOT NULL DEFAULT false,
  proof_hash          TEXT UNIQUE,
  verified_at         TIMESTAMPTZ,
  expires_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_kyc_verifications_fingerprint ON kyc_verifications (fingerprint);
CREATE INDEX idx_kyc_verifications_type ON kyc_verifications (verification_type);

ALTER TABLE kyc_verifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY kyc_verifications_read_all ON kyc_verifications
  FOR SELECT USING (true);

CREATE POLICY kyc_verifications_insert_service ON kyc_verifications
  FOR INSERT WITH CHECK (true);

CREATE POLICY kyc_verifications_update_service ON kyc_verifications
  FOR UPDATE USING (true);

-- Staking records
CREATE TABLE IF NOT EXISTS kyc_stakes (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint           TEXT NOT NULL UNIQUE REFERENCES agents(fingerprint),
  amount                TEXT NOT NULL,
  staked_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cooldown_started_at   TIMESTAMPTZ,
  withdrawn_at          TIMESTAMPTZ,
  slashed               BOOLEAN NOT NULL DEFAULT false,
  slashed_at            TIMESTAMPTZ,
  tx_hash               TEXT,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_kyc_stakes_fingerprint ON kyc_stakes (fingerprint);
CREATE INDEX idx_kyc_stakes_slashed ON kyc_stakes (slashed) WHERE slashed = true;

ALTER TABLE kyc_stakes ENABLE ROW LEVEL SECURITY;

CREATE POLICY kyc_stakes_read_all ON kyc_stakes
  FOR SELECT USING (true);

CREATE POLICY kyc_stakes_insert_service ON kyc_stakes
  FOR INSERT WITH CHECK (true);

CREATE POLICY kyc_stakes_update_service ON kyc_stakes
  FOR UPDATE USING (true);
