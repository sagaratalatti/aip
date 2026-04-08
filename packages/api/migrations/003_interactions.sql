-- 003: Interactions table
-- Agent activity log for all interactions and authentications

CREATE TABLE IF NOT EXISTS interactions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_fingerprint  TEXT NOT NULL REFERENCES agents(fingerprint),
  to_fingerprint    TEXT REFERENCES agents(fingerprint),
  interaction_type  TEXT NOT NULL,
  metadata          JSONB,
  tx_hash           TEXT,
  block_number      BIGINT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_interactions_from ON interactions (from_fingerprint, created_at DESC);
CREATE INDEX idx_interactions_to ON interactions (to_fingerprint, created_at DESC);
CREATE INDEX idx_interactions_type ON interactions (interaction_type);
CREATE INDEX idx_interactions_created_at ON interactions (created_at DESC);

ALTER TABLE interactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY interactions_read_all ON interactions
  FOR SELECT USING (true);

CREATE POLICY interactions_insert_service ON interactions
  FOR INSERT WITH CHECK (true);
