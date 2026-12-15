-- Phase 8: owner-reviewed proposal drafts linked to customer-requested scope.
ALTER TABLE proposals ADD COLUMN discovery_record_id TEXT REFERENCES discovery_records(id);
ALTER TABLE proposals ADD COLUMN service_package_id TEXT REFERENCES service_packages(id);
ALTER TABLE proposals ADD COLUMN proposal_title TEXT NOT NULL DEFAULT '';
ALTER TABLE proposals ADD COLUMN valid_until TEXT;
ALTER TABLE proposals ADD COLUMN delivery_days_min INTEGER;
ALTER TABLE proposals ADD COLUMN delivery_days_max INTEGER;
ALTER TABLE proposals ADD COLUMN payment_terms TEXT NOT NULL DEFAULT '';
ALTER TABLE proposals ADD COLUMN tax_treatment_note TEXT NOT NULL DEFAULT 'Tax treatment must be confirmed before customer issue.';
ALTER TABLE proposals ADD COLUMN assumptions_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE proposals ADD COLUMN exclusions_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE proposals ADD COLUMN created_by_member_id TEXT REFERENCES members(id);
ALTER TABLE proposals ADD COLUMN approved_by_member_id TEXT REFERENCES members(id);
ALTER TABLE proposals ADD COLUMN approved_at TEXT;
ALTER TABLE proposals ADD COLUMN approval_note TEXT NOT NULL DEFAULT '';
ALTER TABLE proposals ADD COLUMN customer_request_evidence TEXT NOT NULL DEFAULT '';
ALTER TABLE proposals ADD COLUMN internal_only INTEGER NOT NULL DEFAULT 1 CHECK (internal_only IN (0,1));

CREATE INDEX IF NOT EXISTS idx_proposals_status_created
  ON proposals(status, sent_at);

CREATE INDEX IF NOT EXISTS idx_proposals_business_status
  ON proposals(business_id,status);

INSERT OR IGNORE INTO schema_migrations(migration_id, checksum)
VALUES ('0009_owner_reviewed_proposals', 'pending');
