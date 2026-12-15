-- Phase 3: customer acceptance and owner-verified payment evidence.
ALTER TABLE deals ADD COLUMN customer_acceptance_ref TEXT;
ALTER TABLE deals ADD COLUMN payment_evidence_ref TEXT;
ALTER TABLE deals ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'unverified';
ALTER TABLE deals ADD COLUMN verified_by_member_id TEXT REFERENCES members(id);
ALTER TABLE deals ADD COLUMN verified_at TEXT;
ALTER TABLE deals ADD COLUMN created_at TEXT;
UPDATE deals SET created_at=COALESCE(paid_at,CURRENT_TIMESTAMP) WHERE created_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_deals_business_status ON deals(business_id,status,created_at);

CREATE TABLE IF NOT EXISTS service_packages (
  id TEXT PRIMARY KEY,
  service_id TEXT NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  scope_json TEXT NOT NULL DEFAULT '[]',
  price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'PKR',
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  delivery_days_min INTEGER,
  delivery_days_max INTEGER,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_service_packages_service_status
  ON service_packages(service_id,status);

INSERT OR IGNORE INTO schema_migrations(migration_id, checksum)
VALUES ('0005_sale_verification_and_packages', 'pending');
