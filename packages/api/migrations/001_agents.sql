-- 001: Agents table
-- Core agent registry stored off-chain for fast lookups

CREATE TABLE IF NOT EXISTS agents (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint   TEXT NOT NULL UNIQUE,
  owner_did     TEXT NOT NULL,
  tba_address   TEXT,
  token_id      TEXT,
  soul_hash     TEXT NOT NULL,
  identity_hash TEXT NOT NULL,
  model_config  TEXT NOT NULL,
  metadata_uri  TEXT,
  metadata      JSONB,
  state         SMALLINT NOT NULL DEFAULT 0,  -- 0=Active, 1=Inactive, 2=Suspended, 3=Dead
  reputation_score INTEGER DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_agents_owner_did ON agents (owner_did);
CREATE INDEX idx_agents_state ON agents (state);
CREATE INDEX idx_agents_created_at ON agents (created_at DESC);

-- RLS
ALTER TABLE agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY agents_read_all ON agents
  FOR SELECT USING (true);

CREATE POLICY agents_insert_service ON agents
  FOR INSERT WITH CHECK (true);

CREATE POLICY agents_update_service ON agents
  FOR UPDATE USING (true);

-- Updated-at trigger
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER agents_updated_at
  BEFORE UPDATE ON agents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
