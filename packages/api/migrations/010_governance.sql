-- packages/api/migrations/010_governance.sql
-- 010: DAO governance indexer tables (proposals, votes, delegations, council, disputes)

CREATE TABLE IF NOT EXISTS dao_proposals (
  id             NUMERIC(78,0) PRIMARY KEY,
  proposer       TEXT NOT NULL,
  description    TEXT NOT NULL,
  targets        TEXT[] NOT NULL,
  values_wei     NUMERIC(78,0)[] NOT NULL,
  calldatas      TEXT[] NOT NULL,
  vote_start     BIGINT NOT NULL,
  vote_end       BIGINT NOT NULL,
  eta            BIGINT,
  state_cache    SMALLINT,
  template       TEXT NOT NULL,
  template_data  JSONB,
  tx_hash        TEXT NOT NULL,
  block_number   BIGINT NOT NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_dao_proposals_state ON dao_proposals (state_cache);
CREATE INDEX idx_dao_proposals_vote_end ON dao_proposals (vote_end DESC);
CREATE INDEX idx_dao_proposals_proposer ON dao_proposals (proposer);

CREATE TABLE IF NOT EXISTS dao_votes (
  proposal_id   NUMERIC(78,0) NOT NULL REFERENCES dao_proposals(id) ON DELETE CASCADE,
  voter         TEXT NOT NULL,
  support       SMALLINT NOT NULL,
  weight        NUMERIC(78,0) NOT NULL,
  reason        TEXT,
  tx_hash       TEXT NOT NULL,
  block_number  BIGINT NOT NULL,
  PRIMARY KEY (proposal_id, voter)
);
CREATE INDEX idx_dao_votes_voter ON dao_votes (voter);

CREATE TABLE IF NOT EXISTS dao_delegations (
  delegator     TEXT PRIMARY KEY,
  delegate      TEXT NOT NULL,
  block_number  BIGINT NOT NULL
);
CREATE INDEX idx_dao_delegations_delegate ON dao_delegations (delegate);

CREATE TABLE IF NOT EXISTS council_members (
  address            TEXT PRIMARY KEY,
  agent_fingerprint  TEXT NOT NULL,
  elected_at         TIMESTAMPTZ NOT NULL,
  removed_at         TIMESTAMPTZ,
  removal_reason     TEXT
);
CREATE INDEX idx_council_members_active ON council_members (removed_at) WHERE removed_at IS NULL;

CREATE TABLE IF NOT EXISTS council_disputes (
  id              BIGINT PRIMARY KEY,
  subject         TEXT NOT NULL,
  dispute_type    SMALLINT NOT NULL,
  opener          TEXT NOT NULL,
  evidence_uri    TEXT,
  is_emergency    BOOLEAN NOT NULL DEFAULT false,
  opened_at       TIMESTAMPTZ NOT NULL,
  resolved_at     TIMESTAMPTZ,
  outcome         SMALLINT
);
CREATE INDEX idx_council_disputes_subject ON council_disputes (subject);
CREATE INDEX idx_council_disputes_state ON council_disputes (resolved_at);

CREATE TABLE IF NOT EXISTS council_dispute_votes (
  dispute_id  BIGINT NOT NULL REFERENCES council_disputes(id) ON DELETE CASCADE,
  voter       TEXT NOT NULL,
  support     BOOLEAN NOT NULL,
  voted_at    TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (dispute_id, voter)
);

CREATE TABLE IF NOT EXISTS dao_indexer_state (
  stream       TEXT PRIMARY KEY,
  last_block   BIGINT NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE dao_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE dao_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dao_delegations ENABLE ROW LEVEL SECURITY;
ALTER TABLE council_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE council_disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE council_dispute_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dao_indexer_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY dao_proposals_read_all ON dao_proposals FOR SELECT USING (true);
CREATE POLICY dao_votes_read_all ON dao_votes FOR SELECT USING (true);
CREATE POLICY dao_delegations_read_all ON dao_delegations FOR SELECT USING (true);
CREATE POLICY council_members_read_all ON council_members FOR SELECT USING (true);
CREATE POLICY council_disputes_read_all ON council_disputes FOR SELECT USING (true);
CREATE POLICY council_dispute_votes_read_all ON council_dispute_votes FOR SELECT USING (true);
CREATE POLICY dao_proposals_service ON dao_proposals FOR ALL USING (true);
CREATE POLICY dao_votes_service ON dao_votes FOR ALL USING (true);
CREATE POLICY dao_delegations_service ON dao_delegations FOR ALL USING (true);
CREATE POLICY council_members_service ON council_members FOR ALL USING (true);
CREATE POLICY council_disputes_service ON council_disputes FOR ALL USING (true);
CREATE POLICY council_dispute_votes_service ON council_dispute_votes FOR ALL USING (true);
CREATE POLICY dao_indexer_state_service ON dao_indexer_state FOR ALL USING (true);

INSERT INTO dao_indexer_state (stream, last_block) VALUES ('governor', 0), ('council', 0), ('token', 0)
  ON CONFLICT (stream) DO NOTHING;
