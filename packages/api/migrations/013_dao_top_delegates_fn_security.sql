-- Migration 013: make SECURITY INVOKER explicit on dao_top_delegates
-- Postgres default is INVOKER which is what we want, but spell it out
-- so future reviewers don't have to check the docs. Body unchanged.

CREATE OR REPLACE FUNCTION dao_top_delegates(p_limit INT)
RETURNS TABLE(delegate TEXT, delegators_count BIGINT)
LANGUAGE sql STABLE SECURITY INVOKER
AS $$
  SELECT delegate, COUNT(*) AS delegators_count
  FROM dao_delegations
  GROUP BY delegate
  ORDER BY delegators_count DESC
  LIMIT p_limit;
$$;
