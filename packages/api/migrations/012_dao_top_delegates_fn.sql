-- Migration 012: dao_top_delegates function for /v1/dao/delegates/top
-- Aggregates dao_delegations to rank delegates by follower count.

CREATE OR REPLACE FUNCTION dao_top_delegates(p_limit INT)
RETURNS TABLE(delegate TEXT, delegators_count BIGINT) AS $$
  SELECT delegate, COUNT(*) AS delegators_count
  FROM dao_delegations
  GROUP BY delegate
  ORDER BY delegators_count DESC
  LIMIT p_limit;
$$ LANGUAGE sql STABLE;
