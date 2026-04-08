-- 005: Agent reputation table
-- Reputation metrics for KYA scoring (0-1000 scale)

CREATE TABLE IF NOT EXISTS agent_reputation (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint         TEXT NOT NULL UNIQUE REFERENCES agents(fingerprint),
  task_success        INTEGER NOT NULL DEFAULT 0,
  interaction_volume  INTEGER NOT NULL DEFAULT 0,
  trust_graph_score   INTEGER NOT NULL DEFAULT 0,
  age_factor          INTEGER NOT NULL DEFAULT 0,
  kyc_level           INTEGER NOT NULL DEFAULT 0,
  fraud_absence       INTEGER NOT NULL DEFAULT 0,
  composite_score     INTEGER NOT NULL DEFAULT 0,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agent_reputation_fingerprint ON agent_reputation (fingerprint);
CREATE INDEX idx_agent_reputation_score ON agent_reputation (composite_score DESC);

ALTER TABLE agent_reputation ENABLE ROW LEVEL SECURITY;

CREATE POLICY agent_reputation_read_all ON agent_reputation
  FOR SELECT USING (true);

CREATE POLICY agent_reputation_service ON agent_reputation
  FOR ALL USING (true);

CREATE TRIGGER agent_reputation_updated_at
  BEFORE UPDATE ON agent_reputation
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
