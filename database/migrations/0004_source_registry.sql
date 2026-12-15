-- Phase 3: source provenance and owner-controlled discovery permissions.
CREATE TABLE IF NOT EXISTS source_registry (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  base_url TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('official_website','directory','open_dataset','referral','manual_import','search_api')),
  terms_url TEXT,
  access_method TEXT NOT NULL CHECK (access_method IN ('manual_research','documented_api','owner_provided','manual_import')),
  status TEXT NOT NULL DEFAULT 'under_review' CHECK (status IN ('under_review','approved','blocked')),
  automation_allowed INTEGER NOT NULL DEFAULT 0 CHECK (automation_allowed IN (0,1)),
  rate_limit_per_minute INTEGER NOT NULL DEFAULT 1 CHECK (rate_limit_per_minute BETWEEN 1 AND 60),
  daily_limit INTEGER NOT NULL DEFAULT 20 CHECK (daily_limit BETWEEN 0 AND 1000),
  approved_by_member_id TEXT REFERENCES members(id),
  reviewed_at TEXT,
  review_notes TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_source_registry_base_url ON source_registry(base_url);
CREATE INDEX IF NOT EXISTS idx_source_registry_status ON source_registry(status, automation_allowed);

ALTER TABLE sources ADD COLUMN registry_id TEXT REFERENCES source_registry(id);

INSERT OR IGNORE INTO schema_migrations(migration_id, checksum)
VALUES ('0004_source_registry', 'pending');
