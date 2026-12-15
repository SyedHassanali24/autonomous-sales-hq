-- Phase 6: structured, owner-supervised customer discovery records.
CREATE TABLE IF NOT EXISTS discovery_records (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  recorded_by_member_id TEXT NOT NULL REFERENCES members(id),
  interaction_date TEXT NOT NULL,
  interaction_type TEXT NOT NULL CHECK (interaction_type IN ('in_person','inbound','referral','video_meeting','phone_call')),
  decision_maker_status TEXT NOT NULL DEFAULT 'unknown' CHECK (decision_maker_status IN ('unknown','confirmed','not_decision_maker')),
  interest_level TEXT NOT NULL DEFAULT 'unclear' CHECK (interest_level IN ('unclear','low','medium','high','not_interested')),
  existing_digital_setup TEXT NOT NULL DEFAULT '',
  confirmed_need TEXT NOT NULL,
  requested_scope TEXT NOT NULL DEFAULT '',
  timeline TEXT NOT NULL DEFAULT '',
  budget_context TEXT NOT NULL DEFAULT '',
  proposal_requested INTEGER NOT NULL DEFAULT 0 CHECK (proposal_requested IN (0,1)),
  proposal_request_evidence TEXT NOT NULL DEFAULT '',
  next_step TEXT NOT NULL,
  follow_up_on TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (proposal_requested = 0 OR length(trim(proposal_request_evidence)) >= 8)
);

CREATE INDEX IF NOT EXISTS idx_discovery_records_business_date
  ON discovery_records(business_id, interaction_date DESC, created_at DESC);

INSERT OR IGNORE INTO schema_migrations(migration_id, checksum)
VALUES ('0008_discovery_records', 'pending');
