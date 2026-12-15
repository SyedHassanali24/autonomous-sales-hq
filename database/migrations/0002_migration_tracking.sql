-- Records applied database migrations. Keep each migration immutable after release.
CREATE TABLE IF NOT EXISTS schema_migrations (
  migration_id TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO schema_migrations(migration_id, checksum)
VALUES ('0001_initial', 'c8c856999032fc260f5920a0860844111a7ad837');