PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS workspace_settings (
  setting_key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS agency_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  display_name TEXT NOT NULL DEFAULT 'Autonomous Sales HQ',
  legal_name TEXT,
  website_url TEXT,
  business_email TEXT,
  business_phone TEXT,
  country_code TEXT NOT NULL DEFAULT 'PK',
  timezone TEXT NOT NULL DEFAULT 'Asia/Karachi',
  identity_verified INTEGER NOT NULL DEFAULT 0 CHECK (identity_verified IN (0,1)),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','admin','operator','viewer')),
  status TEXT NOT NULL DEFAULT 'invited' CHECK (status IN ('invited','active','disabled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  description TEXT NOT NULL DEFAULT '',
  currency TEXT NOT NULL DEFAULT 'PKR',
  price_min INTEGER,
  price_max INTEGER,
  delivery_days_min INTEGER,
  delivery_days_max INTEGER,
  inclusions_json TEXT NOT NULL DEFAULT '[]',
  exclusions_json TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  domain TEXT,
  website_url TEXT,
  industry TEXT NOT NULL,
  city TEXT,
  country_code TEXT NOT NULL DEFAULT 'PK',
  pipeline_stage TEXT NOT NULL DEFAULT 'new',
  priority TEXT NOT NULL DEFAULT 'low',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_business_domain ON businesses(domain) WHERE domain IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_business_pipeline ON businesses(pipeline_stage, priority);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  display_name TEXT,
  role_title TEXT,
  business_email TEXT,
  business_phone TEXT,
  public_source_url TEXT
);

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  source_url TEXT NOT NULL,
  source_name TEXT NOT NULL,
  collection_method TEXT NOT NULL,
  evidence_summary TEXT,
  captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status TEXT NOT NULL DEFAULT 'unverified'
);

CREATE TABLE IF NOT EXISTS contact_permissions (
  id TEXT PRIMARY KEY,
  contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  purpose TEXT NOT NULL,
  evidence_ref TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unknown',
  captured_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT,
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS suppression_list (
  id TEXT PRIMARY KEY,
  contact_fingerprint TEXT NOT NULL,
  channel TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(contact_fingerprint, channel)
);

CREATE TABLE IF NOT EXISTS lead_scores (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  priority TEXT NOT NULL,
  factors_json TEXT NOT NULL,
  explanation TEXT NOT NULL,
  scored_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS lead_events (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  actor_type TEXT NOT NULL,
  actor_id TEXT,
  event_type TEXT NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL,
  description TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  status TEXT NOT NULL DEFAULT 'paused',
  timezone TEXT NOT NULL DEFAULT 'Asia/Karachi',
  schedule_json TEXT NOT NULL DEFAULT '{}',
  quota_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  task_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  priority INTEGER NOT NULL DEFAULT 100,
  input_json TEXT NOT NULL DEFAULT '{}',
  output_json TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  run_after TEXT NOT NULL,
  lease_until TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error_code TEXT
);
CREATE INDEX IF NOT EXISTS idx_tasks_due ON tasks(status, run_after, priority);

CREATE TABLE IF NOT EXISTS agent_runs (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL REFERENCES agents(id),
  task_id TEXT REFERENCES tasks(id),
  started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at TEXT,
  status TEXT NOT NULL,
  usage_units INTEGER NOT NULL DEFAULT 0,
  summary TEXT,
  error_code TEXT
);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  approval_type TEXT NOT NULL,
  draft_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  requested_by TEXT,
  decided_by TEXT REFERENCES users(id),
  decided_at TEXT,
  decision_reason TEXT
);

CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  service_id TEXT REFERENCES services(id),
  market_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'draft',
  daily_discovery_limit INTEGER NOT NULL DEFAULT 20,
  outbound_enabled INTEGER NOT NULL DEFAULT 0 CHECK (outbound_enabled IN (0,1)),
  schedule_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS campaign_leads (
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  stage TEXT NOT NULL DEFAULT 'included',
  permission_checked_at TEXT,
  owner_approved_at TEXT,
  PRIMARY KEY (campaign_id, business_id)
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  contact_id TEXT REFERENCES contacts(id),
  channel TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  language TEXT NOT NULL DEFAULT 'en',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  direction TEXT NOT NULL,
  body TEXT NOT NULL,
  provider_message_id TEXT,
  approval_status TEXT NOT NULL DEFAULT 'not_applicable',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  status TEXT NOT NULL DEFAULT 'draft',
  currency TEXT NOT NULL DEFAULT 'PKR',
  total_minor INTEGER NOT NULL DEFAULT 0,
  scope_json TEXT NOT NULL DEFAULT '[]',
  approved_by TEXT REFERENCES users(id),
  sent_at TEXT
);

CREATE TABLE IF NOT EXISTS deals (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  proposal_id TEXT REFERENCES proposals(id),
  status TEXT NOT NULL DEFAULT 'open',
  value_minor INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'PKR',
  paid_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT REFERENCES users(id),
  actor_agent TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS integrations (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disconnected',
  secret_reference TEXT
);

INSERT OR IGNORE INTO workspace_settings(setting_key, value_json) VALUES
  ('automation_mode', '"assisted"'),
  ('outbound_globally_paused', 'true'),
  ('default_timezone', '"Asia/Karachi"'),
  ('default_market', '"Karachi, Pakistan"');

INSERT OR IGNORE INTO agents(id, name, role, description) VALUES
  ('agent-orbit','ORBIT','manager','Schedules tasks and coordinates approvals'),
  ('agent-scout','SCOUT','lead_discovery','Finds businesses through approved sources'),
  ('agent-lens','LENS','research','Researches public business presence'),
  ('agent-signal','SIGNAL','qualification','Scores potential fit using explainable rules'),
  ('agent-echo','ECHO','outreach','Prepares transparent outreach drafts'),
  ('agent-relay','RELAY','conversations','Organizes inbound replies and handovers'),
  ('agent-closer','CLOSER','sales_support','Supports qualification and next steps'),
  ('agent-pulse','PULSE','follow_up','Tracks consent-aware follow-up tasks'),
  ('agent-studio','STUDIO','proposals','Prepares scoped proposals for approval'),
  ('agent-beacon','BEACON','analytics','Reports funnel and service performance');

INSERT OR IGNORE INTO services(id,name,slug,category,description) VALUES
  ('service-web','Website Development','website-development','development','Business websites and landing pages'),
  ('service-store','E-commerce Development','ecommerce-development','development','Online stores and checkout experiences'),
  ('service-chatbot','AI Chatbots','ai-chatbots','automation','Website assistants and lead capture'),
  ('service-graphics','Graphic Designing','graphic-designing','creative','Brand identity and social creatives'),
  ('service-seo','SEO and Digital Presence','seo-digital-presence','marketing','Website audits and local SEO');