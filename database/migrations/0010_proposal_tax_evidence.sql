-- Phase 8 follow-up: retain a source reference for the owner's tax-treatment review.
ALTER TABLE proposals ADD COLUMN tax_evidence_ref TEXT NOT NULL DEFAULT '';

INSERT OR IGNORE INTO schema_migrations(migration_id, checksum)
VALUES ('0010_proposal_tax_evidence', 'pending');
