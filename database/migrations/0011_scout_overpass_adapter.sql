-- Phase 9: explicit, owner-enabled SCOUT adapter metadata and unverified candidates.
ALTER TABLE source_registry ADD COLUMN adapter_id TEXT;
ALTER TABLE source_registry ADD COLUMN adapter_enabled INTEGER NOT NULL DEFAULT 0
  CHECK (adapter_enabled IN (0,1));

CREATE INDEX IF NOT EXISTS idx_source_registry_adapter
  ON source_registry(adapter_id,adapter_enabled,status);

CREATE TABLE IF NOT EXISTS scout_adapter_runs (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES source_registry(id),
  adapter_id TEXT NOT NULL,
  started_by_member_id TEXT NOT NULL REFERENCES members(id),
  requested_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('running','succeeded','failed','cancelled')),
  http_status INTEGER,
  response_bytes INTEGER NOT NULL DEFAULT 0,
  candidate_count INTEGER NOT NULL DEFAULT 0,
  rejected_count INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_scout_adapter_runs_quota
  ON scout_adapter_runs(source_id,requested_at,status);

CREATE TABLE IF NOT EXISTS scout_candidates (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES source_registry(id),
  adapter_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  provider_type TEXT NOT NULL CHECK (provider_type IN ('node','way','relation')),
  name TEXT NOT NULL,
  amenity TEXT NOT NULL CHECK (amenity IN ('restaurant','cafe')),
  cuisine TEXT,
  street TEXT,
  suburb TEXT,
  postcode TEXT,
  website_url TEXT,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  source_url TEXT NOT NULL,
  attribution_url TEXT NOT NULL,
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (review_status IN ('unverified','verified','rejected')),
  reviewed_by_member_id TEXT REFERENCES members(id),
  reviewed_at TEXT,
  imported_business_id TEXT REFERENCES businesses(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(source_id,provider_id)
);

CREATE INDEX IF NOT EXISTS idx_scout_candidates_review
  ON scout_candidates(review_status,last_seen_at DESC);

CREATE INDEX IF NOT EXISTS idx_scout_candidates_business
  ON scout_candidates(imported_business_id);

INSERT OR IGNORE INTO schema_migrations(migration_id,checksum)
VALUES ('0011_scout_overpass_adapter','pending');

CREATE TABLE IF NOT EXISTS scout_source_daily_usage (
  source_id TEXT NOT NULL REFERENCES source_registry(id),
  usage_date TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count BETWEEN 0 AND 10),
  last_requested_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(source_id,usage_date)
);
