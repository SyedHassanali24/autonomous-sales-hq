-- Phase 4: bounded task leases, retries, and completion timestamps.
ALTER TABLE tasks ADD COLUMN claim_token TEXT;
ALTER TABLE tasks ADD COLUMN max_attempts INTEGER NOT NULL DEFAULT 3;
ALTER TABLE tasks ADD COLUMN completed_at TEXT;
CREATE INDEX IF NOT EXISTS idx_tasks_claimable ON tasks(status,run_after,priority);
CREATE INDEX IF NOT EXISTS idx_tasks_lease ON tasks(status,lease_until);
CREATE INDEX IF NOT EXISTS idx_agent_runs_agent_started ON agent_runs(agent_id,started_at);
INSERT OR IGNORE INTO schema_migrations(migration_id,checksum)
VALUES ('0006_scheduler_leases_and_retries','pending');
INSERT OR IGNORE INTO workspace_settings(setting_key,value_json)
VALUES ('agents_globally_paused','true');
