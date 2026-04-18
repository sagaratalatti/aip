-- packages/api/migrations/011_governance_checks.sql
-- 011: CHECK constraints on governance enum-like columns (defensive against buggy indexer)

ALTER TABLE dao_votes
  ADD CONSTRAINT dao_votes_support_check CHECK (support IN (0, 1, 2));

ALTER TABLE dao_proposals
  ADD CONSTRAINT dao_proposals_state_cache_check CHECK (state_cache IS NULL OR state_cache BETWEEN 0 AND 7);

ALTER TABLE council_disputes
  ADD CONSTRAINT council_disputes_type_check CHECK (dispute_type BETWEEN 0 AND 1);

ALTER TABLE council_disputes
  ADD CONSTRAINT council_disputes_outcome_check CHECK (outcome IS NULL OR outcome BETWEEN 0 AND 3);

ALTER TABLE dao_indexer_state
  ADD CONSTRAINT dao_indexer_state_stream_check CHECK (stream IN ('governor', 'council', 'token'));
