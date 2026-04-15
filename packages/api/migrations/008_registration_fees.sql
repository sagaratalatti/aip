-- 008: Registration fee tracking
-- Records each USDC registration fee payment for audit trail

CREATE TABLE IF NOT EXISTS registration_fees (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint   TEXT NOT NULL REFERENCES agents(fingerprint),
  amount        TEXT NOT NULL,
  tx_hash       TEXT,
  payer_address TEXT,
  paid_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_registration_fees_fingerprint ON registration_fees (fingerprint);
CREATE INDEX idx_registration_fees_paid_at ON registration_fees (paid_at DESC);

ALTER TABLE registration_fees ENABLE ROW LEVEL SECURITY;

CREATE POLICY registration_fees_read_all ON registration_fees
  FOR SELECT USING (true);

CREATE POLICY registration_fees_insert_service ON registration_fees
  FOR INSERT WITH CHECK (true);
