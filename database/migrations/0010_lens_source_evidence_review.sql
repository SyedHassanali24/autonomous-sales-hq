-- LENS: preserve owner review provenance for manually captured research sources.
ALTER TABLE sources ADD COLUMN review_note TEXT;
ALTER TABLE sources ADD COLUMN reviewed_by_member_id TEXT REFERENCES members(id);
ALTER TABLE sources ADD COLUMN reviewed_at TEXT;
CREATE INDEX IF NOT EXISTS idx_sources_business_status ON sources(business_id,status,captured_at);
INSERT OR IGNORE INTO schema_migrations(migration_id, checksum)
VALUES ('0010_lens_source_evidence_review', 'pending');
