-- 004: Graph edges table
-- Materialized trust graph for agent-to-agent relationships

CREATE TABLE IF NOT EXISTS graph_edges (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_node   TEXT NOT NULL,
  from_type   TEXT NOT NULL DEFAULT 'agent',
  to_node     TEXT NOT NULL,
  to_type     TEXT NOT NULL DEFAULT 'agent',
  edge_type   TEXT NOT NULL,
  weight      REAL NOT NULL DEFAULT 1.0,
  metadata    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  UNIQUE(from_node, to_node, edge_type)
);

CREATE INDEX idx_graph_edges_from ON graph_edges (from_node);
CREATE INDEX idx_graph_edges_to ON graph_edges (to_node);
CREATE INDEX idx_graph_edges_type ON graph_edges (edge_type);
CREATE INDEX idx_graph_edges_weight ON graph_edges (weight DESC);

ALTER TABLE graph_edges ENABLE ROW LEVEL SECURITY;

CREATE POLICY graph_edges_read_all ON graph_edges
  FOR SELECT USING (true);

CREATE POLICY graph_edges_service ON graph_edges
  FOR ALL USING (true);

CREATE TRIGGER graph_edges_updated_at
  BEFORE UPDATE ON graph_edges
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
