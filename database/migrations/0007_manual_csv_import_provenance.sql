-- Phase 5: provenance for owner/admin initiated CSV imports.
CREATE TABLE IF NOT EXISTS lead_import_batches (
  id TEXT PRIMARY KEY,
  file_name TEXT NOT NULL,
  source_description TEXT,
  total_rows INTEGER NOT NULL CHECK (total_rows BETWEEN 1 AND 15),
  created_rows INTEGER NOT NULL DEFAULT 0 CHECK (created_rows >= 0),
  duplicate_rows INTEGER NOT NULL DEFAULT 0 CHECK (duplicate_rows >= 0),
  invalid_rows INTEGER NOT NULL DEFAULT 0 CHECK (invalid_rows >= 0),
  imported_by_member_id TEXT NOT NULL REFERENCES members(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE businesses ADD COLUMN import_batch_id TEXT REFERENCES lead_import_batches(id);
CREATE INDEX IF NOT EXISTS idx_business_import_batch ON businesses(import_batch_id);

INSERT OR IGNORE INTO schema_migrations(migration_id, checksum)
VALUES ('0007_manual_csv_import_provenance', 'pending');
