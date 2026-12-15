-- Phase 2: Cloudflare Access identity mapping and team membership.
-- Cloudflare Access authenticates the person; D1 stores only application roles.
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','operator','viewer')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  invited_by_member_id TEXT REFERENCES members(id),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_members_single_active_owner
  ON members(role)
  WHERE role = 'owner' AND status = 'active';

CREATE INDEX IF NOT EXISTS idx_members_status_role
  ON members(status, role);

ALTER TABLE audit_log ADD COLUMN actor_member_id TEXT REFERENCES members(id);
ALTER TABLE approvals ADD COLUMN decided_by_member_id TEXT REFERENCES members(id);

INSERT OR IGNORE INTO workspace_settings(setting_key, value_json)
VALUES ('auth_provider', '"cloudflare_access"');

INSERT OR IGNORE INTO schema_migrations(migration_id, checksum)
VALUES ('0003_access_membership', 'pending');
