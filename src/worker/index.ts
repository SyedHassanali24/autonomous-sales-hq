import { Hono } from 'hono';
import { normalizeCredentialFreeHttpsUrl, validateSourceApproval } from '../shared/sources';
import { hasOwnerVerifiedSaleAttestation, isSaleVerificationComplete, isValidPaymentEvidenceReference } from '../shared/saleVerification';
import { karachiDateOnly } from '../shared/karachiDateTime';
import { SCOUT_QUOTA_RESERVATION_SQL } from '../shared/scoutQuota';
import { validateDiscoveryInput } from '../shared/discovery';
import { validateFieldVisitInput } from '../shared/fieldVisitLog';
import { validateProposalApprovalNote, validateProposalInput, validateProposalTaxReview } from '../shared/proposals';
import { validateAgencyIdentityAttestation } from '../shared/agencyIdentity';
import { validateInitialPipelineStage, validateManualPipelineTransition } from '../shared/pipeline';
import { getDailyScheduleState, isValidTimeZone, retryDelayMinutes } from '../shared/scheduler';
import { hasCompleteLeadEvidence } from '../shared/scoring';
import { getScheduledAgentTaskType, isAllowedAgentTask } from '../shared/taskPolicy';
import { summarizeAgentTask } from '../shared/taskSummary';
import { buildBeaconReport } from '../shared/beacon';
import { buildSignalReview } from '../shared/signalReview';
import { buildStudioReadinessDigest, type StudioProposalRequest, type StudioActivePackage } from '../shared/studio';
import { buildScoutSourceReadiness, type ScoutSourceRecord } from '../shared/scout';
import {
  fetchScoutOverpassCandidates,
  isScoutOverpassSource,
  isScoutOverpassRegistryUrl,
  normalizeIndependentScoutEvidenceUrl,
  SCOUT_OSM_ATTRIBUTION_URL,
  SCOUT_OVERPASS_ADAPTER_ID,
  SCOUT_OVERPASS_ENDPOINT,
  type ScoutOverpassSource,
} from '../shared/scoutOverpass';
import { buildLensEvidenceDigest, type LensSourceRecord } from '../shared/lensDigest';
import { buildCloserSummary, type CloserDiscovery } from '../shared/closer';
import { buildPulseReport, type PulseFollowUpRecord } from '../shared/pulse';
import { buildRelayHandover, validateInboundMessage } from '../shared/relay';
import { buildEchoDraft, ECHO_PERMISSION_PURPOSE } from '../shared/echo';
import { createContactFingerprint, type ContactFingerprintChannel } from '../shared/contactFingerprint';
import { buildOrbitQueueAudit, type OrbitDependencySnapshot, type OrbitTaskSnapshot } from '../shared/orbit';
import { validateSourceReview } from '../shared/lens';
import { inspectLensWebsite, validateLensWebsiteTarget, LensWebsiteInspectionError, type LensWebsiteInspection } from '../shared/lensWebsite';
import { buildLensReviewBrief } from '../shared/lensBrief';
import { verifyCloudflareAccessJwt } from '../shared/accessJwt';
import { contactSupportsPermissionChannel, hasOwnerVerifiedPermissionAttestation } from '../shared/permissions';
import { getIdentityRateLimitKey, isRateLimited, type RateLimitBinding } from '../shared/rateLimit';

type AccessIdentity = { email?: string; name?: string; user_uuid?: string };
type AccessExecutionContext = ExecutionContext & { access?: { getIdentity(): Promise<AccessIdentity | null> } };
const ACCESS_ISSUER = 'https://sparkling-hall-9f28.cloudflareaccess.com';
const ACCESS_AUDIENCE = 'e7e82e4f69057f19cc55567fd41e313a62b482e57564242ccde508e837554344';

// Static Assets currently run behind Cloudflare's internal router, which does not
// forward ctx.access to the user Worker. Verify the edge-issued Access JWT instead.
async function getAccessIdentity(request: Request, config: { APP_ENV?: string; ACCESS_ISSUER?: string; ACCESS_AUDIENCE?: string }): Promise<AccessIdentity | null> {
  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token) return null;
  return verifyCloudflareAccessJwt(token, {
    issuer: config.ACCESS_ISSUER || ACCESS_ISSUER,
    audience: config.ACCESS_AUDIENCE || ACCESS_AUDIENCE,
  });
}
type MemberRole = 'owner' | 'admin' | 'operator' | 'viewer';
type Member = {
  id: string; email: string; display_name: string; role: MemberRole;
  status: 'active' | 'disabled'; created_at: string;
};
type Bindings = { DB: D1Database; ASSETS: { fetch(request: Request): Promise<Response> }; APP_ENV?: string; ACCESS_ISSUER?: string; ACCESS_AUDIENCE?: string; EDGE_RATE_LIMITER?: RateLimitBinding; MEMBER_RATE_LIMITER?: RateLimitBinding };
type AgentRow = { id:string; name:string; role:string; description:string; enabled:number; status:string; timezone:string; schedule_json:string; quota_json:string };
type TaskRow = { id:string; agent_id:string; agent_role:string; task_type:string; status:string; priority:number; input_json:string; output_json:string|null; idempotency_key:string; run_after:string; lease_until:string|null; attempts:number; last_error_code:string|null; claim_token:string|null; max_attempts:number; completed_at:string|null };
type Variables = { identity: AccessIdentity; member: Member };

export const api = new Hono<{ Bindings: Bindings; Variables: Variables }>();
const stages = new Set(['new','researched','qualified','approval','contacted','interested','proposal','won','lost','suppressed']);
const priorities = new Set(['high','medium','low']);
const assignableRoles = new Set(['admin','operator','viewer']);

const SELECT_MEMBER = 'SELECT id, email, display_name, role, status, created_at FROM members WHERE email = ? COLLATE NOCASE LIMIT 1';
const SELECT_MEMBER_BY_ID = 'SELECT id, email, display_name, role, status, created_at FROM members WHERE id = ?';
const AUDIT_INSERT = 'INSERT INTO audit_log (id, actor_member_id, action, entity_type, entity_id, metadata_json) VALUES (?, ?, ?, ?, ?, ?)';

const TASK_DEPENDENCY_CLAIM_GUARD = `CASE
  WHEN json_valid(t.input_json) = 0 THEN 0
  WHEN json_type(t.input_json) <> 'object' THEN 0
  WHEN json_type(t.input_json, '$.depends_on') IS NULL THEN 1
  WHEN json_type(t.input_json, '$.depends_on') <> 'array' THEN 0
  WHEN json_array_length(t.input_json, '$.depends_on') > 10 THEN 0
  WHEN EXISTS (
    SELECT 1
    FROM json_each(t.input_json, '$.depends_on') AS dependency
    WHERE dependency.type <> 'text'
      OR length(trim(dependency.value)) = 0
      OR trim(dependency.value) <> dependency.value
      OR length(dependency.value) > 128
      OR NOT EXISTS (
        SELECT 1 FROM tasks prerequisite
        WHERE prerequisite.id = dependency.value
          AND prerequisite.status = 'succeeded'
      )
  ) THEN 0
  ELSE 1
END = 1`;


function normalizeEmail(value: string): string { return value.trim().toLowerCase(); }
function validEmail(value: string): boolean { return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value); }
function validText(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max;
}
function canWriteOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  return !!origin && origin === new URL(request.url).origin;
}
function parseWebsite(value: unknown): { url: string | null; domain: string | null } | null {
  if (value === undefined || value === null || value === '') return { url: null, domain: null };
  if (typeof value !== 'string' || value.length > 500) return null;
  try {
    const candidate = value.trim().startsWith('http') ? value.trim() : 'https://' + value.trim();
    const parsed = new URL(candidate);
    if (parsed.username || parsed.password) return null;
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname.includes('.')) return null;
    parsed.hash = '';
    parsed.search = '';
    return { url: parsed.toString().replace(/\/$/, ''), domain: parsed.hostname.toLowerCase().replace(/^www\./, '') };
  } catch { return null; }
}
async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  const lengthHeader = request.headers.get('content-length');
  if (lengthHeader !== null) {
    const length = Number(lengthHeader);
    if (!Number.isSafeInteger(length) || length < 0 || length > 65_536) return null;
  }
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 65_536) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    try { await reader.cancel(); } catch { /* stream already closed */ }
    return null;
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const text = new TextDecoder().decode(bytes);
    if (!text.trim()) return null;
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch { return null; }
}
async function audit(db: D1Database, actor: Member, action: string, entityType: string, entityId: string | null, metadata: Record<string, unknown> = {}) {
  await db.prepare(AUDIT_INSERT).bind(crypto.randomUUID(), actor.id, action, entityType, entityId, JSON.stringify(metadata)).run();
}
function permits(member: Member, roles: MemberRole[]): boolean { return roles.includes(member.role); }

api.get('/health', async (c) => {
  const environment = c.env.APP_ENV || 'production';
  const clientIp = c.req.header('cf-connecting-ip') || 'unknown';
  if (await isRateLimited(c.env.EDGE_RATE_LIMITER, 'edge:' + clientIp, Boolean(c.env.APP_ENV))) {
    return c.json({ error: 'RATE_LIMITED', message: 'Too many requests. Please retry shortly.' }, 429, { 'Retry-After': '60' });
  }
  try {
    const [database, paused, enabledAgents, outboundPause] = await Promise.all([
      c.env.DB.prepare('SELECT 1 AS ready').first<{ready:number}>(),
      settingValue(c.env.DB,'agents_globally_paused'),
      c.env.DB.prepare("SELECT COUNT(*) AS total FROM agents WHERE enabled=1 AND status='dry_run'").first<{total:number}>(),
      settingValue(c.env.DB,'outbound_globally_paused'),
    ]);
    if (database?.ready !== 1 || !enabledAgents) throw new Error('HEALTH_DEPENDENCY_UNAVAILABLE');
    const outbound = outboundPause === true ? 'paused' : outboundPause === false ? 'unpaused' : 'unknown';
    return c.json({
      app: 'Autonomous Sales HQ', phase: 2, auth: 'cloudflare_access',
      environment, database: 'ready', outbound,
      agents: paused === false && enabledAgents.total > 0 ? 'dry_run' : 'disabled',
      timestamp: new Date().toISOString(),
    });
  } catch {
    return c.json({
      app: 'Autonomous Sales HQ', phase: 2, auth: 'cloudflare_access',
      environment, database: 'unavailable', outbound: 'unknown', agents: 'unknown',
      timestamp: new Date().toISOString(),
    }, 503);
  }
});

// Cloudflare Access is the identity provider. No request-supplied email is trusted.
api.use('*', async (c, next) => {
  if (c.req.path === '/health') return next();
  const access = (c.executionCtx as AccessExecutionContext).access;
  let identity: AccessIdentity | null = null;
  try {
    identity = access && typeof access.getIdentity === 'function'
      ? (await access.getIdentity()) ?? null
      : await getAccessIdentity(c.req.raw, c.env);
  } catch {
    const clientIp = c.req.header('cf-connecting-ip') || 'unknown';
    if (await isRateLimited(c.env.EDGE_RATE_LIMITER, 'edge:' + clientIp, Boolean(c.env.APP_ENV))) {
      return c.json({ error: 'RATE_LIMITED', message: 'Too many requests. Please retry shortly.' }, 429, { 'Retry-After': '60' });
    }
    return c.json({ error: 'ACCESS_IDENTITY_UNAVAILABLE' }, 401);
  }
  if (!identity) {
    const clientIp = c.req.header('cf-connecting-ip') || 'unknown';
    if (await isRateLimited(c.env.EDGE_RATE_LIMITER, 'edge:' + clientIp, Boolean(c.env.APP_ENV))) {
      return c.json({ error: 'RATE_LIMITED', message: 'Too many requests. Please retry shortly.' }, 429, { 'Retry-After': '60' });
    }
    return c.json({ error: 'ACCESS_NOT_CONFIGURED', message: 'A valid Cloudflare Access identity is required.' }, 401);
  }
  const email = identity?.email ? normalizeEmail(identity.email) : '';
  if (!validEmail(email)) {
    const clientIp = c.req.header('cf-connecting-ip') || 'unknown';
    if (await isRateLimited(c.env.EDGE_RATE_LIMITER, 'edge:' + clientIp, Boolean(c.env.APP_ENV))) {
      return c.json({ error: 'RATE_LIMITED', message: 'Too many requests. Please retry shortly.' }, 429, { 'Retry-After': '60' });
    }
    return c.json({ error: 'ACCESS_IDENTITY_INVALID' }, 401);
  }
  const identityKey = await getIdentityRateLimitKey(identity.user_uuid, email);
  if (await isRateLimited(c.env.MEMBER_RATE_LIMITER, identityKey, Boolean(c.env.APP_ENV))) {
    return c.json({ error: 'RATE_LIMITED', message: 'Workspace request limit reached. Please retry shortly.' }, 429, { 'Retry-After': '60' });
  }
  c.set('identity', { ...identity, email });

  if (c.req.path === '/auth/state' || c.req.path === '/auth/bootstrap') return next();

  const member = await c.env.DB.prepare(SELECT_MEMBER).bind(email).first<Member>();
  if (!member || member.status !== 'active') {
    return c.json({ error: 'MEMBER_NOT_AUTHORIZED', message: 'Your email is not an active workspace member.' }, 403);
  }
  c.set('member', member);

  if (['POST','PUT','PATCH','DELETE'].includes(c.req.method)) {
    if (!canWriteOrigin(c.req.raw)) return c.json({ error: 'INVALID_ORIGIN' }, 403);
    if (c.req.method !== 'DELETE' && !c.req.header('content-type')?.toLowerCase().includes('application/json')) {
      return c.json({ error: 'JSON_CONTENT_TYPE_REQUIRED' }, 400);
    }
    if (Number(c.req.header('content-length') || 0) > 65_536) return c.json({ error: 'REQUEST_TOO_LARGE' }, 413);
  }
  return next();
});

api.get('/auth/state', async (c) => {
  const identity = c.get('identity');
  const member = await c.env.DB.prepare(SELECT_MEMBER).bind(identity.email!).first<Member>();
  if (member?.status === 'active') return c.json({ state: 'authenticated', member });
  const owner = await c.env.DB.prepare("SELECT id FROM members WHERE role = 'owner' AND status = 'active' LIMIT 1").first<{ id: string }>();
  if (!owner) return c.json({ state: 'bootstrap_required', identity: { email: identity.email, name: identity.name || '' } });
  return c.json({ error: 'MEMBER_NOT_AUTHORIZED' }, 403);
});

api.post('/auth/bootstrap', async (c) => {
  const identity = c.get('identity');
  if (!canWriteOrigin(c.req.raw)) return c.json({ error: 'INVALID_ORIGIN' }, 403);
  const body = await readJsonObject(c.req.raw);
  const displayName = body && validText(body.display_name, 2, 80)
    ? body.display_name.trim()
    : (identity.name?.trim() || identity.email!.split('@')[0].slice(0, 80));

  const owner = await c.env.DB.prepare("SELECT id FROM members WHERE role = 'owner' AND status = 'active' LIMIT 1").first<{ id: string }>();
  if (owner) return c.json({ error: 'OWNER_ALREADY_CONFIGURED' }, 409);

  const id = crypto.randomUUID();
  let bootstrapWrites;
  try {
    bootstrapWrites = await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO members (id, email, display_name, role, status) SELECT ?, ?, ?, 'owner', 'active' WHERE NOT EXISTS (SELECT 1 FROM members WHERE role='owner' AND status='active')",
      ).bind(id, identity.email!, displayName),
      c.env.DB.prepare(
        "INSERT INTO workspace_settings(setting_key, value_json) SELECT 'owner_bootstrapped','true' WHERE changes() > 0 ON CONFLICT(setting_key) DO UPDATE SET value_json='true',updated_at=CURRENT_TIMESTAMP",
      ),
      c.env.DB.prepare(
        "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'owner_bootstrap','member',?,'{}' WHERE changes() > 0",
      ).bind(crypto.randomUUID(), id, id),
    ]);
  } catch {
    return c.json({ error: 'OWNER_BOOTSTRAP_CONFLICT' }, 409);
  }
  if ((bootstrapWrites[0]?.meta?.changes ?? 0) === 0) {
    return c.json({ error: 'OWNER_BOOTSTRAP_CONFLICT' }, 409);
  }

  const member = await c.env.DB.prepare(SELECT_MEMBER_BY_ID).bind(id).first<Member>();
  if (!member) return c.json({ error: 'OWNER_BOOTSTRAP_MEMBER_MISSING' }, 500);
  return c.json({ state: 'authenticated', member }, 201);
});

api.get('/auth/me', (c) => c.json({ member: c.get('member') }));

api.get('/team/members', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const result = await c.env.DB.prepare(
    "SELECT id,email,display_name,role,status,created_at FROM members ORDER BY CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, display_name",
  ).all<Member>();
  return c.json({ members: result.results || [] });
});

api.post('/team/members', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error: 'OWNER_REQUIRED' }, 403);
  const body = await readJsonObject(c.req.raw);
  if (!body || !validText(body.email, 3, 254) || !validEmail(body.email.trim())) return c.json({ error: 'VALID_EMAIL_REQUIRED' }, 400);
  if (!validText(body.display_name, 2, 80)) return c.json({ error: 'DISPLAY_NAME_REQUIRED' }, 400);
  if (typeof body.role !== 'string' || !assignableRoles.has(body.role)) return c.json({ error: 'INVALID_MEMBER_ROLE' }, 400);
  const id = crypto.randomUUID();
  const normalizedEmail = normalizeEmail(body.email);
  try {
    const memberWrites = await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO members(id,email,display_name,role,status,invited_by_member_id) VALUES(?,?,?,?, 'active', ?)",
      ).bind(id, normalizedEmail, body.display_name.trim(), body.role, actor.id),
      c.env.DB.prepare(
        "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
      ).bind(crypto.randomUUID(),actor.id,'member_added','member',id,JSON.stringify({role:body.role})),
    ]);
    if ((memberWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'MEMBER_CREATE_FAILED'},500);
  } catch {
    const duplicate = await c.env.DB.prepare('SELECT id FROM members WHERE email=?').bind(normalizedEmail).first();
    if (duplicate) return c.json({ error: 'MEMBER_ALREADY_EXISTS' }, 409);
    return c.json({error:'MEMBER_CREATE_ATOMIC_WRITE_FAILED'},500);
  }
  const created = await c.env.DB.prepare(SELECT_MEMBER_BY_ID).bind(id).first<Member>();
  return c.json({
    member: created,
    note: 'Add this exact email to the Cloudflare Access allow policy before the member signs in.',
  }, 201);
});

api.patch('/team/members/:id', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error: 'OWNER_REQUIRED' }, 403);
  const id = c.req.param('id');
  const target = await c.env.DB.prepare(SELECT_MEMBER_BY_ID).bind(id).first<Member>();
  if (!target) return c.json({ error: 'MEMBER_NOT_FOUND' }, 404);
  if (target.role === 'owner') return c.json({ error: 'OWNER_ROLE_PROTECTED' }, 400);
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: 'INVALID_JSON' }, 400);
  if (body.status !== undefined && !['active','disabled'].includes(String(body.status))) return c.json({ error: 'INVALID_MEMBER_STATUS' }, 400);
  if (body.role !== undefined && (typeof body.role !== 'string' || !assignableRoles.has(body.role))) return c.json({ error: 'INVALID_MEMBER_ROLE' }, 400);
  const nextRole = typeof body.role === 'string' ? body.role : target.role;
  const nextStatus = typeof body.status === 'string' ? body.status : target.status;
  const memberWrites = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE members SET role=?, status=?, updated_at=CURRENT_TIMESTAMP WHERE id=? AND role=? AND status=?")
      .bind(nextRole,nextStatus,id,target.role,target.status),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'member_updated','member',id,JSON.stringify({role:nextRole,status:nextStatus})),
  ]);
  if ((memberWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'MEMBER_UPDATE_CONFLICT'},409);
  return c.json({ success: true });
});

api.get('/agency/profile', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error: 'OWNER_REQUIRED' }, 403);
  const profile = await c.env.DB.prepare(
    'SELECT id,display_name,legal_name,website_url,business_email,business_phone,country_code,timezone,identity_verified,updated_at FROM agency_profile WHERE id=1',
  ).first();
  return c.json({ profile });
});

api.patch('/agency/profile', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error: 'OWNER_REQUIRED' }, 403);
  const body = await readJsonObject(c.req.raw);
  if (!body || !validText(body.display_name, 2, 100)) {
    return c.json({ error: 'AGENCY_NAME_REQUIRED' }, 400);
  }

  const legalName = typeof body.legal_name === 'string' ? body.legal_name.trim() : '';
  if (legalName.length > 150) return c.json({error:'INVALID_LEGAL_NAME'},400);

  const email = typeof body.business_email === 'string' ? normalizeEmail(body.business_email) : '';
  if (email && !validEmail(email)) return c.json({ error: 'INVALID_BUSINESS_EMAIL' }, 400);

  const phone = typeof body.business_phone === 'string' ? body.business_phone.trim() : '';
  if (phone.length > 40) return c.json({ error: 'INVALID_BUSINESS_PHONE' }, 400);

  const website = parseWebsite(body.website_url === undefined ? '' : body.website_url);
  if (!website) return c.json({ error: 'INVALID_WEBSITE_URL' }, 400);

  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO agency_profile (id,display_name,legal_name,website_url,business_email,business_phone,country_code,timezone,identity_verified) VALUES (1,?,?,?,?,?, 'PK','Asia/Karachi',0) ON CONFLICT(id) DO UPDATE SET display_name=excluded.display_name,legal_name=excluded.legal_name,website_url=excluded.website_url,business_email=excluded.business_email,business_phone=excluded.business_phone,country_code='PK',timezone='Asia/Karachi',identity_verified=0,updated_at=CURRENT_TIMESTAMP",
    ).bind(body.display_name.trim(), legalName || null, website.url, email || null, phone || null),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) VALUES (?,?,?,?,?,?)",
    ).bind(crypto.randomUUID(),actor.id,'agency_profile_updated','agency_profile','1',JSON.stringify({
      hasLegalName:!!legalName,hasWebsite:!!website.url,hasBusinessEmail:!!email,hasBusinessPhone:!!phone,
    })),
  ]);

  const profile = await c.env.DB.prepare(
    'SELECT id,display_name,legal_name,website_url,business_email,business_phone,country_code,timezone,identity_verified,updated_at FROM agency_profile WHERE id=1',
  ).first();
  return c.json({ profile, note: 'Business identity remains unverified until supporting evidence is checked.' });
});

api.post('/agency/profile/verify', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error: 'OWNER_REQUIRED' }, 403);
  const body = await readJsonObject(c.req.raw);
  const attestation = body && validateAgencyIdentityAttestation(body);
  if (!attestation) return c.json({
    error: 'AGENCY_IDENTITY_EVIDENCE_REQUIRED',
    message: 'Provide an HTTPS reference to the official registration or tax evidence, confirm that the exact legal name matches it, and attest that you are authorised to verify this agency record.',
  }, 400);

  const current = await c.env.DB.prepare(
    'SELECT id,legal_name,identity_verified FROM agency_profile WHERE id=1',
  ).first<{id:number;legal_name:string|null;identity_verified:number}>();
  if (!current || !current.legal_name?.trim()) {
    return c.json({ error: 'AGENCY_LEGAL_NAME_REQUIRED', message: 'Save the exact registered legal name before recording an identity attestation.' }, 409);
  }
  if (current.identity_verified === 1) {
    return c.json({ error: 'AGENCY_IDENTITY_ALREADY_ATTESTED' }, 409);
  }

  const attestationWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE agency_profile SET identity_verified=1,updated_at=CURRENT_TIMESTAMP WHERE id=1 AND COALESCE(identity_verified,0)=0 AND legal_name=? AND length(trim(COALESCE(legal_name,'')))>=2",
    ).bind(current.legal_name),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(
      crypto.randomUUID(),actor.id,'agency_identity_owner_attested','agency_profile','1',
      JSON.stringify({
        evidence_ref:attestation.evidence_ref,
        legal_name_matches_document:true,
        owner_authorized_to_attest:true,
        verification_level:'owner_attested_only',
      }),
    ),
  ]);
  if ((attestationWrites[0]?.meta?.changes ?? 0) === 0) {
    return c.json({ error: 'AGENCY_IDENTITY_ATTESTATION_CONFLICT', message: 'The agency profile changed. Refresh it and review the legal name again.' }, 409);
  }

  const profile = await c.env.DB.prepare(
    'SELECT id,display_name,legal_name,website_url,business_email,business_phone,country_code,timezone,identity_verified,updated_at FROM agency_profile WHERE id=1',
  ).first();
  return c.json({
    profile,
    note: 'Owner attestation recorded with its evidence reference. This is not third-party certification or mailbox/phone verification.',
  });
});

api.get('/services', async (c) => {
  const privileged = ['owner','admin'].includes(c.get('member').role);
  const result = await c.env.DB.prepare(
    privileged
      ? 'SELECT id,name,slug,category,status,description,currency,price_min,price_max,delivery_days_min,delivery_days_max,inclusions_json,exclusions_json FROM services ORDER BY name'
      : "SELECT id,name,slug,category,status,description,currency,price_min,price_max,delivery_days_min,delivery_days_max,inclusions_json,exclusions_json FROM services WHERE status='active' ORDER BY name",
  ).all();
  return c.json({ services: result.results || [] });
});

api.post('/services', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const body = await readJsonObject(c.req.raw);
  if (!body || !validText(body.name, 2, 100) || !validText(body.category, 2, 40)) return c.json({ error: 'SERVICE_NAME_AND_CATEGORY_REQUIRED' }, 400);
  const slug = (validText(body.slug, 2, 100) ? body.slug : body.name)
    .trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slug) return c.json({ error: 'INVALID_SERVICE_SLUG' }, 400);
  for (const field of ['price_min','price_max'] as const) {
    const value = body[field];
    if (value !== undefined && value !== null && (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)) {
      return c.json({ error: 'INVALID_PRICE' }, 400);
    }
  }
  const priceMin = body.price_min === undefined || body.price_min === null ? null : body.price_min as number;
  const priceMax = body.price_max === undefined || body.price_max === null ? null : body.price_max as number;
  if (priceMin !== null && priceMax !== null && priceMax < priceMin) {
    return c.json({ error: 'INVALID_PRICE_RANGE' }, 400);
  }
  const currency = body.currency === undefined ? 'PKR' : body.currency;
  if (currency !== 'PKR' && currency !== 'USD') return c.json({ error: 'INVALID_CURRENCY' }, 400);
  const id = crypto.randomUUID();
  try {
    const serviceWrites = await c.env.DB.batch([
      c.env.DB.prepare(
        'INSERT INTO services(id,name,slug,category,description,currency,price_min,price_max) VALUES(?,?,?,?,?,?,?,?)',
      ).bind(
        id, body.name.trim(), slug, body.category.trim(),
        typeof body.description === 'string' ? body.description.trim().slice(0,2000) : '',
        currency,
        priceMin,
        priceMax,
      ),
      c.env.DB.prepare(
        "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
      ).bind(crypto.randomUUID(),actor.id,'service_created','service',id,'{}'),
    ]);
    if ((serviceWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'SERVICE_CREATE_FAILED'},500);
  } catch {
    const duplicate = await c.env.DB.prepare('SELECT id FROM services WHERE slug=?').bind(slug).first();
    if (duplicate) return c.json({ error: 'SERVICE_SLUG_ALREADY_EXISTS' }, 409);
    return c.json({error:'SERVICE_CREATE_ATOMIC_WRITE_FAILED'},500);
  }
  return c.json({ id, status: 'draft' }, 201);
});

api.patch('/services/:id', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const id = c.req.param('id');
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: 'INVALID_JSON' }, 400);
  const existing = await c.env.DB.prepare('SELECT id,status,price_min,price_max FROM services WHERE id=?').bind(id).first<{id:string;status:string;price_min:number|null;price_max:number|null}>();
  if (!existing) return c.json({ error: 'SERVICE_NOT_FOUND' }, 404);
  if (existing.status === 'active' && actor.role !== 'owner') return c.json({ error: 'ACTIVE_SERVICE_OWNER_ONLY' }, 403);
  const updates: string[] = [];
  const values: (string | number | null)[] = [];
  if (body.name !== undefined) {
    if (!validText(body.name, 2, 100)) return c.json({ error: 'INVALID_SERVICE_NAME' }, 400);
    updates.push('name=?'); values.push(body.name.trim());
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.length > 2000) return c.json({ error: 'INVALID_DESCRIPTION' }, 400);
    updates.push('description=?'); values.push(body.description.trim());
  }
  if (body.status !== undefined) {
    if (!['draft','active','archived'].includes(String(body.status))) return c.json({ error: 'INVALID_SERVICE_STATUS' }, 400);
    if (body.status === 'active' && actor.role !== 'owner') return c.json({ error: 'OWNER_APPROVAL_REQUIRED' }, 403);
    updates.push('status=?'); values.push(String(body.status));
  }
  for (const field of ['price_min','price_max'] as const) {
    if (body[field] !== undefined) {
      const value = body[field];
      if (value !== null && (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)) return c.json({ error: 'INVALID_PRICE' }, 400);
      updates.push(field + '=?'); values.push(value as number | null);
    }
  }
  if (!updates.length) return c.json({ error: 'NO_CHANGES' }, 400);
  const nextPriceMin = body.price_min === undefined ? existing.price_min : body.price_min as number | null;
  const nextPriceMax = body.price_max === undefined ? existing.price_max : body.price_max as number | null;
  if (nextPriceMin !== null && nextPriceMax !== null && nextPriceMax < nextPriceMin) {
    return c.json({ error: 'INVALID_PRICE_RANGE' }, 400);
  }
  let whereSql = ' WHERE id=? AND status=? AND price_min IS ? AND price_max IS ?';
  if (actor.role !== 'owner') whereSql += " AND status!='active'";
  values.push(id,existing.status,existing.price_min,existing.price_max);
  const updateWrites = await c.env.DB.batch([
    c.env.DB.prepare('UPDATE services SET ' + updates.join(',') + whereSql).bind(...values),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'service_updated','service',id,JSON.stringify({fields:updates.map((x)=>x.split('=')[0])})),
  ]);
  if ((updateWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'SERVICE_UPDATE_CONFLICT'},409);
  return c.json({ success: true });
});


api.get('/crm/imports', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const result = await c.env.DB.prepare(
    'SELECT id,file_name,source_description,total_rows,created_rows,duplicate_rows,invalid_rows,created_at FROM lead_import_batches ORDER BY created_at DESC LIMIT 20',
  ).all();
  return c.json({ imports: result.results || [] });
});

api.post('/crm/import/manual', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const body = await readJsonObject(c.req.raw);
  if (!body || !Array.isArray(body.rows) || body.rows.length < 1 || body.rows.length > 15) {
    return c.json({ error: 'CSV_ROWS_MUST_BE_BETWEEN_1_AND_15' }, 400);
  }
  const fileName = validText(body.file_name, 1, 120)
    ? body.file_name.trim().replace(/[\\/]/g, '_')
    : 'business-import.csv';
  const sourceDescription = typeof body.source_description === 'string' && body.source_description.trim().length
    ? body.source_description.trim().slice(0, 240)
    : null;

  type ImportRow = {
    name: string; normalizedName: string; industry: string; city: string | null;
    country: string; websiteUrl: string | null; domain: string | null;
    email: string | null; phone: string | null; sourceUrl: string | null;
  };
  const prepared: ImportRow[] = [];
  const seenDomains = new Set<string>();
  const seenIdentities = new Set<string>();
  let duplicateCount = 0;
  let invalidCount = 0;

  for (const raw of body.rows as unknown[]) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      invalidCount++;
      continue;
    }
    const row = raw as Record<string, unknown>;
    if (!validText(row.name, 2, 120) || !validText(row.industry, 2, 80)) {
      invalidCount++;
      continue;
    }
    const name = row.name.trim();
    const normalizedName = name.toLowerCase();
    const industry = row.industry.trim();
    const city = typeof row.city === 'string' && row.city.trim() ? row.city.trim() : null;
    if (city && !validText(city, 2, 100)) {
      invalidCount++;
      continue;
    }
    const country = typeof row.country_code === 'string' && /^[A-Z]{2}$/i.test(row.country_code.trim())
      ? row.country_code.trim().toUpperCase()
      : 'PK';
    const website = parseWebsite(row.website_url);
    if (!website) {
      invalidCount++;
      continue;
    }
    const email = typeof row.business_email === 'string' && row.business_email.trim()
      ? row.business_email.trim().toLowerCase()
      : null;
    const phone = typeof row.business_phone === 'string' && row.business_phone.trim()
      ? row.business_phone.trim()
      : null;
    if ((email && !validEmail(email)) || (phone && (phone.length < 7 || phone.length > 40))) {
      invalidCount++;
      continue;
    }

    let sourceUrl: string | null = null;
    if (typeof row.source_url === 'string' && row.source_url.trim()) {
      try {
        const parsed = new URL(row.source_url.trim());
        if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.') || parsed.username || parsed.password) {
          invalidCount++;
          continue;
        }
        sourceUrl = parsed.toString();
      } catch {
        invalidCount++;
        continue;
      }
    } else if (website.url?.startsWith('https://')) {
      sourceUrl = website.url;
    }

    const identityKey = normalizedName + '|' + (city || '').toLowerCase() + '|' + country;
    if ((website.domain && seenDomains.has(website.domain)) || seenIdentities.has(identityKey)) {
      duplicateCount++;
      continue;
    }
    const existing = await c.env.DB.prepare(
      "SELECT id FROM businesses WHERE (? IS NOT NULL AND domain=?) OR (normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?) LIMIT 1",
    ).bind(website.domain, website.domain, normalizedName, city, country).first<{id:string}>();
    if (existing) {
      duplicateCount++;
      seenIdentities.add(identityKey);
      if (website.domain) seenDomains.add(website.domain);
      continue;
    }
    seenIdentities.add(identityKey);
    if (website.domain) seenDomains.add(website.domain);
    prepared.push({
      name, normalizedName, industry, city, country,
      websiteUrl: website.url, domain: website.domain,
      email, phone, sourceUrl,
    });
  }

  const totalRows = body.rows.length;
  const batchId = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [
    c.env.DB.prepare(
      'INSERT INTO lead_import_batches(id,file_name,source_description,total_rows,created_rows,duplicate_rows,invalid_rows,imported_by_member_id) VALUES(?,?,?,?,0,0,?,?)',
    ).bind(batchId,fileName,sourceDescription,totalRows,invalidCount,actor.id),
  ];

  for (const row of prepared) {
    const businessId = crypto.randomUUID();
    statements.push(c.env.DB.prepare(
      "INSERT INTO businesses(id,name,normalized_name,domain,website_url,industry,city,country_code,pipeline_stage,priority,import_batch_id) SELECT ?,?,?,?,?,?,?,?,'new','low',? WHERE NOT EXISTS (SELECT 1 FROM businesses WHERE (? IS NOT NULL AND domain=?) OR (normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?))",
    ).bind(
      businessId,row.name,row.normalizedName,row.domain,row.websiteUrl,row.industry,row.city,row.country,batchId,
      row.domain,row.domain,row.normalizedName,row.city,row.country,
    ));
    statements.push(c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'imported',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),businessId,actor.id,JSON.stringify({
      import_batch_id:batchId, file_name:fileName, source_description:sourceDescription,
      contact_permission:'unknown', source_status:'unverified',
    })));
    if (row.email || row.phone) {
      statements.push(c.env.DB.prepare(
        'INSERT INTO contacts(id,business_id,business_email,business_phone,public_source_url) SELECT ?,?,?,?,? WHERE changes() > 0',
      ).bind(crypto.randomUUID(),businessId,row.email,row.phone,row.sourceUrl));
    }
    if (row.sourceUrl) {
      statements.push(c.env.DB.prepare(
        "INSERT INTO sources(id,business_id,source_url,source_name,collection_method,evidence_summary,status) SELECT ?,?,?,?,'manual_import',?,'unverified' WHERE changes() > 0",
      ).bind(
        crypto.randomUUID(),businessId,row.sourceUrl,
        ('CSV import · ' + fileName).slice(0,120),
        sourceDescription || 'Imported from a manually supplied CSV; not independently verified.',
      ));
    }
  }

  statements.push(c.env.DB.prepare(
    'UPDATE lead_import_batches SET created_rows=(SELECT COUNT(*) FROM businesses WHERE import_batch_id=?),duplicate_rows=?-invalid_rows-(SELECT COUNT(*) FROM businesses WHERE import_batch_id=?) WHERE id=?',
  ).bind(batchId,totalRows,batchId,batchId));
  statements.push(c.env.DB.prepare(
    "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,json_object('total_rows',total_rows,'created_rows',created_rows,'duplicate_rows',duplicate_rows,'invalid_rows',invalid_rows) FROM lead_import_batches WHERE id=?",
  ).bind(crypto.randomUUID(),actor.id,'business_csv_imported','lead_import_batch',batchId,batchId));
  await c.env.DB.batch(statements);
  const savedBatch = await c.env.DB.prepare(
    'SELECT total_rows,created_rows,duplicate_rows,invalid_rows FROM lead_import_batches WHERE id=?',
  ).bind(batchId).first<{total_rows:number;created_rows:number;duplicate_rows:number;invalid_rows:number}>();
  if (!savedBatch) return c.json({error:'IMPORT_BATCH_NOT_FOUND_AFTER_SAVE'},500);
  return c.json({
    id:batchId,total_rows:savedBatch.total_rows,created_count:savedBatch.created_rows,
    duplicate_count:savedBatch.duplicate_rows,invalid_count:savedBatch.invalid_rows,
    note:'Manual import only. No message was sent; contact permissions remain unknown.',
  },201);
});

api.get('/crm/businesses', async (c) => {
  const q = (c.req.query('q') || '').trim().slice(0,100);
  const stage = c.req.query('stage');
  const rawLimit = Number(c.req.query('limit') || 50);
  const limit = Number.isInteger(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 50;
  const rawOffset = Number(c.req.query('offset') || 0);
  const offset = Number.isSafeInteger(rawOffset) && rawOffset >= 0 ? Math.min(1_000_000, rawOffset) : 0;
  const clauses: string[] = [];
  const values: (string | number)[] = [];
  if (q) {
    clauses.push('(b.name LIKE ? OR b.industry LIKE ? OR b.city LIKE ? OR b.domain LIKE ?)');
    const pattern = '%' + q.replace(/[%_]/g, '') + '%';
    values.push(pattern, pattern, pattern, pattern);
  }
  if (stage && stages.has(stage)) { clauses.push('b.pipeline_stage=?'); values.push(stage); }
  const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS total FROM businesses b' + where).bind(...values).first<{total:number}>();
  const result = await c.env.DB.prepare(
    'SELECT b.id,b.name,b.website_url,b.domain,b.industry,b.city,b.country_code,b.pipeline_stage,b.priority,b.created_at,b.updated_at,' +
    '(SELECT ls.score FROM lead_scores ls WHERE ls.business_id=b.id ORDER BY ls.scored_at DESC LIMIT 1) AS score ' +
    'FROM businesses b' + where + ' ORDER BY b.updated_at DESC LIMIT ? OFFSET ?',
  ).bind(...values, limit, offset).all();
  return c.json({ businesses: result.results || [], total: count?.total || 0, limit, offset });
});

api.post('/crm/businesses', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const body = await readJsonObject(c.req.raw);
  if (!body || !validText(body.name, 2, 120) || !validText(body.industry, 2, 80)) return c.json({ error: 'BUSINESS_NAME_AND_INDUSTRY_REQUIRED' }, 400);
  if (body.city !== undefined && body.city !== null && !validText(body.city, 2, 100)) return c.json({ error: 'INVALID_CITY' }, 400);
  const website = parseWebsite(body.website_url);
  if (!website) return c.json({ error: 'INVALID_WEBSITE_URL' }, 400);
  const country = typeof body.country_code === 'string' && /^[A-Z]{2}$/i.test(body.country_code) ? body.country_code.toUpperCase() : 'PK';
  const name = body.name.trim();
  const normalized = name.toLowerCase();
  const city = typeof body.city === 'string' ? body.city.trim() : null;
  const duplicate = await c.env.DB.prepare(
    "SELECT id FROM businesses WHERE (domain IS NOT NULL AND ? IS NOT NULL AND domain=?) OR (normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?) LIMIT 1",
  ).bind(website.domain, website.domain, normalized, city, country).first<{id:string}>();
  if (duplicate) return c.json({ error: 'POSSIBLE_DUPLICATE', existing_id: duplicate.id }, 409);
  if (!validateInitialPipelineStage(body.pipeline_stage)) return c.json({
    error:'INITIAL_PIPELINE_STAGE_MUST_BE_NEW',
    message:'Every new business starts in New. Proposal and Won are assigned only by their evidence-backed workflows.',
  },400);
  const stage = 'new';
  const priority = typeof body.priority === 'string' && priorities.has(body.priority) ? body.priority : 'low';
  const id = crypto.randomUUID();
  let businessWrites;
  try {
    businessWrites = await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO businesses(id,name,normalized_name,domain,website_url,industry,city,country_code,pipeline_stage,priority) SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM businesses WHERE (domain=? AND ? IS NOT NULL) OR (normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?))",
      ).bind(
        id,name,normalized,website.domain,website.url,body.industry.trim(),city,country,stage,priority,
        website.domain,website.domain,normalized,city,country,
      ),
      c.env.DB.prepare(
        "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'created',? WHERE changes() > 0",
      ).bind(crypto.randomUUID(),id,actor.id,JSON.stringify({source:'manual'})),
      c.env.DB.prepare(
        "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
      ).bind(crypto.randomUUID(),actor.id,'business_created','business',id,JSON.stringify({industry:body.industry.trim()})),
    ]);
  } catch { return c.json({ error: 'BUSINESS_ALREADY_EXISTS_OR_AUDIT_FAILED' }, 409); }
  if ((businessWrites[0]?.meta?.changes ?? 0) === 0) {
    const existing = await c.env.DB.prepare(
      "SELECT id FROM businesses WHERE (domain=? AND ? IS NOT NULL) OR (normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?) LIMIT 1",
    ).bind(website.domain,website.domain,normalized,city,country).first<{id:string}>();
    return c.json({error:'POSSIBLE_DUPLICATE',existing_id:existing?.id||null},409);
  }
  return c.json({ id, name, website_url: website.url, pipeline_stage: stage, priority }, 201);
});

api.get('/crm/suppressions', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const result=await c.env.DB.prepare(
    `SELECT sl.id,sl.contact_fingerprint,sl.channel,sl.reason,sl.created_at,
      ct.id AS contact_id,ct.display_name AS contact_name,b.name AS business_name
     FROM suppression_list sl
     LEFT JOIN audit_log added ON added.id=(
       SELECT al.id FROM audit_log al
       WHERE al.entity_type='contact_suppression' AND al.entity_id=sl.id
         AND al.action='contact_suppression_added'
       ORDER BY al.created_at DESC,al.id DESC LIMIT 1
     )
     LEFT JOIN contacts ct ON ct.id=json_extract(added.metadata_json,'$.contact_id')
     LEFT JOIN businesses b ON b.id=ct.business_id
     ORDER BY sl.created_at DESC,sl.id DESC LIMIT 100`,
  ).all<{id:string;contact_fingerprint:string;channel:string;reason:string;created_at:string;contact_id:string|null;contact_name:string|null;business_name:string|null}>();
  return c.json({suppressions:result.results||[]});
});

api.post('/crm/contacts/:contactId/suppression', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const body=await readJsonObject(c.req.raw);
  if(!body) return c.json({error:'INVALID_JSON'},400);
  if(!['email','whatsapp','phone','website_chat'].includes(String(body.channel))) {
    return c.json({error:'INVALID_SUPPRESSION_CHANNEL'},400);
  }
  if(!['customer_opt_out','legal_request','owner_risk_hold','other'].includes(String(body.reason))) {
    return c.json({error:'INVALID_SUPPRESSION_REASON'},400);
  }
  const evidenceRef=body.evidence_ref;
  if(typeof evidenceRef!=='string' || evidenceRef.trim()!==evidenceRef || evidenceRef.length<8 || evidenceRef.length>200 ||
    evidenceRef.includes('@') || /\+?\d[\d\s().-]{6,}\d/.test(evidenceRef)) {
    return c.json({error:'SAFE_SUPPRESSION_EVIDENCE_REFERENCE_REQUIRED'},400);
  }
  const channel=String(body.channel) as ContactFingerprintChannel;
  const contactId=c.req.param('contactId');
  const contact=await c.env.DB.prepare(
    'SELECT id,business_email,business_phone FROM contacts WHERE id=?',
  ).bind(contactId).first<{id:string;business_email:string|null;business_phone:string|null}>();
  if(!contact) return c.json({error:'CONTACT_NOT_FOUND'},404);
  const fingerprint=await createContactFingerprint({
    channel,
    email:contact.business_email,
    phone:contact.business_phone,
    contact_id:contact.id,
  });
  if(!fingerprint) return c.json({error:'CONTACT_FINGERPRINT_UNAVAILABLE'},409);
  const id=crypto.randomUUID();
  const writes=await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT OR IGNORE INTO suppression_list(id,contact_fingerprint,channel,reason) VALUES (?,?,?,?)',
    ).bind(id,fingerprint,channel,String(body.reason)),
    c.env.DB.prepare(
      "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'contact_suppression_added','contact_suppression',?,? WHERE changes()>0",
    ).bind(crypto.randomUUID(),actor.id,id,JSON.stringify({
      contact_id:contact.id,channel,reason:String(body.reason),evidence_ref:evidenceRef,
    })),
  ]);
  if((writes[0]?.meta?.changes??0)===0) {
    const existing=await c.env.DB.prepare(
      'SELECT id,reason FROM suppression_list WHERE contact_fingerprint=? AND channel=? LIMIT 1',
    ).bind(fingerprint,channel).first<{id:string;reason:string}>();
    if(!existing) return c.json({error:'SUPPRESSION_WRITE_CONFLICT'},409);
    return c.json({success:true,duplicate:true,id:existing.id,channel,reason:existing.reason});
  }
  return c.json({success:true,duplicate:false,id,channel,reason:String(body.reason)},201);
});

api.delete('/crm/suppressions/:id', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const body=await readJsonObject(c.req.raw);
  if(!body) return c.json({error:'INVALID_JSON'},400);
  if(!['customer_reconsented','incorrect_entry','duplicate_entry'].includes(String(body.reason))) {
    return c.json({error:'INVALID_SUPPRESSION_REMOVAL_REASON'},400);
  }
  const evidenceRef=body.evidence_ref;
  if(typeof evidenceRef!=='string' || evidenceRef.trim()!==evidenceRef || evidenceRef.length<8 || evidenceRef.length>200 ||
    evidenceRef.includes('@') || /\+?\d[\d\s().-]{6,}\d/.test(evidenceRef)) {
    return c.json({error:'SAFE_SUPPRESSION_EVIDENCE_REFERENCE_REQUIRED'},400);
  }
  const suppressionId=c.req.param('id');
  const existing=await c.env.DB.prepare(
    'SELECT id,contact_fingerprint,channel,reason FROM suppression_list WHERE id=?',
  ).bind(suppressionId).first<{id:string;contact_fingerprint:string;channel:string;reason:string}>();
  if(!existing) return c.json({error:'SUPPRESSION_NOT_FOUND'},404);
  const writes=await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM suppression_list WHERE id=?').bind(suppressionId),
    c.env.DB.prepare(
      "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'contact_suppression_removed','contact_suppression',?,? WHERE changes()>0",
    ).bind(crypto.randomUUID(),actor.id,suppressionId,JSON.stringify({
      contact_fingerprint:existing.contact_fingerprint,channel:existing.channel,
      original_reason:existing.reason,removal_reason:String(body.reason),evidence_ref:evidenceRef,
    })),
  ]);
  if((writes[0]?.meta?.changes??0)===0) return c.json({error:'SUPPRESSION_REMOVE_CONFLICT'},409);
  return c.json({success:true,removed:true,id:suppressionId});
});

api.get('/crm/messages/:messageId/echo-draft', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const message = await c.env.DB.prepare(
    "SELECT m.id AS message_id,m.body,m.direction,c.id AS conversation_id,c.status AS conversation_status,c.channel,c.contact_id,b.name AS business_name,ct.id AS linked_contact_id,ct.display_name AS contact_name,ct.business_email,ct.business_phone,ct.public_source_url FROM messages m JOIN conversations c ON c.id=m.conversation_id JOIN businesses b ON b.id=c.business_id LEFT JOIN contacts ct ON ct.id=c.contact_id AND ct.business_id=c.business_id WHERE m.id=? LIMIT 1",
  ).bind(c.req.param('messageId')).first<{message_id:string;body:string;direction:string;conversation_id:string;conversation_status:string;channel:string;contact_id:string|null;linked_contact_id:string|null;business_name:string;contact_name:string|null;business_email:string|null;business_phone:string|null;public_source_url:string|null}>();
  if (!message) return c.json({ error: 'INBOUND_MESSAGE_NOT_FOUND' }, 404);
  if (message.direction !== 'inbound') return c.json({ error: 'INBOUND_MESSAGE_REQUIRED' }, 400);
  if (message.conversation_status !== 'open') return c.json({ error: 'CONVERSATION_NOT_OPEN', message: 'ECHO drafts are limited to open inbound conversations.' }, 409);
  const latestInbound = await c.env.DB.prepare(
    "SELECT id FROM messages WHERE conversation_id=? AND direction='inbound' ORDER BY created_at DESC,id DESC LIMIT 1",
  ).bind(message.conversation_id).first<{id:string}>();
  if (latestInbound?.id !== message.message_id) return c.json({ error: 'LATEST_INBOUND_MESSAGE_REQUIRED', message: 'Prepare the draft from the latest inbound message in this conversation.' }, 409);
  if (!message.contact_id) return c.json({ error: 'CONTACT_LINK_REQUIRED', message: 'Link this inbound conversation to a CRM contact before preparing a draft.' }, 409);
  if (!message.linked_contact_id) return c.json({ error: 'CONTACT_BUSINESS_MISMATCH', message: 'The linked contact must belong to the same business as the conversation.' }, 409);
  const permissionChannel = message.channel === 'website' ? 'website_chat' : message.channel;
  if (!['email','whatsapp','phone','website_chat'].includes(permissionChannel)) {
    return c.json({ error: 'CHANNEL_NOT_SUPPORTED_FOR_DRAFT', message: 'ECHO drafts are limited to email, WhatsApp, phone and website chat.' }, 409);
  }
  if (!contactSupportsPermissionChannel({
    business_email:message.business_email,
    business_phone:message.business_phone,
    public_source_url:message.public_source_url,
  },permissionChannel)) {
    return c.json({
      error:'CONTACT_CHANNEL_ROUTE_INVALID',
      channel:permissionChannel,
      message:'The linked CRM contact does not have a valid route for this channel; ECHO did not prepare a draft.',
    },409);
  }
  const permission = await c.env.DB.prepare(
    "SELECT id,evidence_ref FROM contact_permissions WHERE contact_id=? AND channel=? AND purpose=? AND status='granted' AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP) ORDER BY captured_at DESC LIMIT 1",
  ).bind(message.contact_id,permissionChannel,ECHO_PERMISSION_PURPOSE).first<{id:string;evidence_ref:string}>();
  if (!permission || !permission.evidence_ref || permission.evidence_ref.trim().length < 8) {
    return c.json({ error: 'EXPLICIT_RESPONSE_PERMISSION_REQUIRED', required_purpose: ECHO_PERMISSION_PURPOSE, message: 'An active, evidence-backed permission for customer-requested service responses on this exact channel is required.' }, 403);
  }
  const contactFingerprint = await createContactFingerprint({
    channel:permissionChannel as ContactFingerprintChannel,
    email:message.business_email,
    phone:message.business_phone,
    contact_id:message.contact_id,
  });
  if (!contactFingerprint) return c.json({error:'CONTACT_FINGERPRINT_UNAVAILABLE',message:'A safe channel-specific contact fingerprint could not be generated; ECHO did not prepare a draft.'},409);
  const suppression = await c.env.DB.prepare(
    'SELECT id FROM suppression_list WHERE contact_fingerprint=? AND channel=? LIMIT 1',
  ).bind(contactFingerprint,permissionChannel).first<{id:string}>();
  if (suppression) return c.json({error:'CONTACT_CHANNEL_SUPPRESSED',channel:permissionChannel,message:'This contact has an active workspace suppression for this channel; ECHO did not prepare a draft.'},403);
  const priorReply = await c.env.DB.prepare(
    "SELECT id FROM messages WHERE conversation_id=? AND direction='outbound' LIMIT 1",
  ).bind(message.conversation_id).first<{id:string}>();
  if (priorReply) return c.json({ error: 'CONVERSATION_ALREADY_HAS_OUTBOUND_REPLY', message: 'This conversation already contains an outbound message. Review it manually; ECHO will not create another draft.' }, 409);
  const agencyIdentity = await c.env.DB.prepare('SELECT identity_verified,legal_name FROM agency_profile WHERE id=1').first<{identity_verified:number;legal_name:string|null}>();
  if (agencyIdentity?.identity_verified !== 1 || !agencyIdentity.legal_name?.trim()) {
    return c.json({
      error: 'AGENCY_IDENTITY_OWNER_ATTESTATION_REQUIRED',
      message: 'ECHO drafting is held until the Owner records an evidence-backed agency identity attestation.',
    }, 409);
  }
  const agencyProfile = await c.env.DB.prepare('SELECT display_name FROM agency_profile WHERE id=1').first<{display_name:string}>();
  const agencyName = agencyProfile?.display_name?.trim() || 'Brandwala Digital Studio';
  const draft = buildEchoDraft({ business_name:agencyName,contact_name:message.contact_name,channel:permissionChannel as 'email'|'whatsapp'|'phone'|'website_chat',customer_message:message.body });
  return c.json({ message_id:message.message_id,conversation_id:message.conversation_id,permission_id:permission.id,permission_purpose:ECHO_PERMISSION_PURPOSE,draft });
});

api.get('/crm/conversations', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const rawLimit = Number(c.req.query('limit') || 50);
  const limit = Number.isInteger(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 50;
  const result = await c.env.DB.prepare(
    `SELECT m.id AS message_id,m.conversation_id,m.direction,m.body,m.created_at,c.channel,c.language,c.status AS conversation_status,b.id AS business_id,b.name AS business_name,c.contact_id AS contact_id,ct.display_name AS contact_name FROM messages m JOIN conversations c ON c.id=m.conversation_id JOIN businesses b ON b.id=c.business_id LEFT JOIN contacts ct ON ct.id=c.contact_id AND ct.business_id=c.business_id WHERE m.direction='inbound' ORDER BY m.created_at DESC LIMIT ?`,
  ).bind(limit).all();
  return c.json({ messages: result.results || [] });
});

api.post('/crm/businesses/:id/conversations/inbound', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const businessId = c.req.param('id');
  const business = await c.env.DB.prepare('SELECT id,name FROM businesses WHERE id=?').bind(businessId).first<{id:string;name:string}>();
  if (!business) return c.json({ error: 'BUSINESS_NOT_FOUND' }, 404);
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: 'INVALID_JSON' }, 400);
  const input = validateInboundMessage(body);
  if (!input) return c.json({ error: 'INVALID_INBOUND_MESSAGE', message: 'Choose a valid inbound channel and provide a message of 1–4,000 characters.' }, 400);
  if (input.contact_id) {
    const contact = await c.env.DB.prepare('SELECT id FROM contacts WHERE id=? AND business_id=?').bind(input.contact_id,businessId).first();
    if (!contact) return c.json({ error: 'CONTACT_NOT_FOUND_FOR_BUSINESS' }, 400);
  }
  const conversationId = crypto.randomUUID();
  const messageId = crypto.randomUUID();
  const recordedAt = new Date().toISOString();
  const inboundWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO conversations(id,business_id,contact_id,channel,status,language,created_at,updated_at) SELECT ?,id,?,?,'open',?,?,? FROM businesses WHERE id=?",
    ).bind(conversationId,input.contact_id,input.channel,input.language,recordedAt,recordedAt,businessId),
    c.env.DB.prepare(
      "INSERT INTO messages(id,conversation_id,direction,body,approval_status,created_at) SELECT ?,?,'inbound',?,'not_applicable',? WHERE changes() > 0",
    ).bind(messageId,conversationId,input.body,recordedAt),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'inbound_conversation_recorded',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),businessId,actor.id,JSON.stringify({conversation_id:conversationId,message_id:messageId,channel:input.channel,source:'manual'})),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'inbound_conversation_recorded','conversation',conversationId,JSON.stringify({business_id:businessId,channel:input.channel})),
  ]);
  if ((inboundWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'BUSINESS_NOT_FOUND'},404);
  return c.json({
    conversation_id:conversationId,message_id:messageId,direction:'inbound',message_sent:false,customer_notified:false,
    handover:buildRelayHandover({business_name:business.name,channel:input.channel,body:input.body,recorded_at:recordedAt}),
  },201);
});

api.get('/crm/businesses/:id', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const id = c.req.param('id');
  const business = await c.env.DB.prepare('SELECT * FROM businesses WHERE id=?').bind(id).first();
  if (!business) return c.json({ error: 'BUSINESS_NOT_FOUND' }, 404);
  const [contacts,sources,events,score,permissions,deals,discoveries,fieldVisitEvents] = await Promise.all([
    c.env.DB.prepare('SELECT * FROM contacts WHERE business_id=? ORDER BY rowid').bind(id).all(),
    c.env.DB.prepare("SELECT s.*,(SELECT json_extract(le.payload_json,'$.review_note') FROM lead_events le WHERE le.business_id=s.business_id AND le.event_type='source_reviewed' AND json_extract(le.payload_json,'$.source_id')=s.id ORDER BY le.created_at DESC LIMIT 1) AS review_note,(SELECT le.actor_id FROM lead_events le WHERE le.business_id=s.business_id AND le.event_type='source_reviewed' AND json_extract(le.payload_json,'$.source_id')=s.id ORDER BY le.created_at DESC LIMIT 1) AS reviewed_by_member_id,(SELECT le.created_at FROM lead_events le WHERE le.business_id=s.business_id AND le.event_type='source_reviewed' AND json_extract(le.payload_json,'$.source_id')=s.id ORDER BY le.created_at DESC LIMIT 1) AS reviewed_at,(SELECT le.payload_json FROM lead_events le WHERE le.business_id=s.business_id AND le.event_type='lens_website_inspection' AND json_extract(le.payload_json,'$.source_id')=s.id ORDER BY le.created_at DESC LIMIT 1) AS latest_lens_inspection_json,(SELECT le.payload_json FROM lead_events le WHERE le.business_id=s.business_id AND le.event_type='lens_internal_review_brief_created' AND json_extract(le.payload_json,'$.source_id')=s.id ORDER BY le.created_at DESC LIMIT 1) AS latest_lens_review_brief_json FROM sources s WHERE s.business_id=? ORDER BY s.captured_at DESC").bind(id).all(),
    c.env.DB.prepare('SELECT * FROM lead_events WHERE business_id=? ORDER BY created_at DESC LIMIT 50').bind(id).all(),
    c.env.DB.prepare('SELECT * FROM lead_scores WHERE business_id=? ORDER BY scored_at DESC LIMIT 1').bind(id).first(),
    c.env.DB.prepare('SELECT cp.id,cp.contact_id,cp.channel,cp.purpose,cp.status,cp.evidence_ref,cp.captured_at,cp.expires_at,cp.revoked_at FROM contact_permissions cp JOIN contacts ct ON ct.id=cp.contact_id WHERE ct.business_id=? ORDER BY cp.captured_at DESC').bind(id).all(),
    c.env.DB.prepare('SELECT id,business_id,proposal_id,status,value_minor,currency,paid_at,customer_acceptance_ref,payment_evidence_ref,verification_status,verified_by_member_id,verified_at,created_at FROM deals WHERE business_id=? ORDER BY created_at DESC').bind(id).all(),
    c.env.DB.prepare('SELECT id,interaction_date,interaction_type,decision_maker_status,interest_level,existing_digital_setup,confirmed_need,requested_scope,timeline,budget_context,proposal_requested,proposal_request_evidence,next_step,follow_up_on,created_at FROM discovery_records WHERE business_id=? ORDER BY interaction_date DESC,created_at DESC LIMIT 50').bind(id).all(),
    c.env.DB.prepare("SELECT id,payload_json,created_at FROM lead_events WHERE business_id=? AND event_type='field_visit_recorded' ORDER BY created_at DESC LIMIT 30").bind(id).all(),
  ]);
  const fieldVisits = (fieldVisitEvents.results || []).flatMap((item) => {
    const event = item as Record<string, unknown>;
    try {
      const payload = JSON.parse(String(event.payload_json)) as Record<string, unknown>;
      if (typeof payload.field_visit_id !== 'string' || typeof payload.visit_date !== 'string' ||
          typeof payload.outcome !== 'string' || typeof payload.notes !== 'string' || typeof payload.next_step !== 'string') return [];
      return [{
        id:payload.field_visit_id,
        visit_date:payload.visit_date,
        outcome:payload.outcome,
        notes:payload.notes,
        next_step:payload.next_step,
        created_at:String(event.created_at || ''),
      }];
    } catch {
      return [];
    }
  });
  const role = actor.role;
  const permissionRows = (permissions.results || []).map((item) => {
    if (role === 'owner') return item;
    const { evidence_ref: _evidenceRef, ...safePermission } = item as Record<string, unknown>;
    return safePermission;
  });
  const dealRows = role === 'owner' ? deals.results || [] : role === 'admin' ? (deals.results || []).map((item) => {
    const { customer_acceptance_ref: _acceptanceRef, payment_evidence_ref: _paymentRef, verified_by_member_id: _verifiedBy, ...safeDeal } = item as Record<string, unknown>;
    return safeDeal;
  }) : [];
  return c.json({
    business, contacts:contacts.results || [], sources:sources.results || [],
    events:(events.results || []).map((item) => { const event=item as Record<string,unknown>; return {id:event.id,event_type:event.event_type,created_at:event.created_at}; }),
    permissions:permissionRows, deals:dealRows, discoveries:discoveries.results || [], field_visits:fieldVisits, latest_score:score || null,
  });
});

api.get('/crm/businesses/:id/closer-summary', async (c) => {
  if (!permits(c.get('member'), ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const businessId = c.req.param('id');
  const business = await c.env.DB.prepare('SELECT id,name FROM businesses WHERE id=?').bind(businessId).first<{id:string;name:string}>();
  if (!business) return c.json({ error: 'BUSINESS_NOT_FOUND' }, 404);
  const discovery = await c.env.DB.prepare(
    'SELECT interaction_date,decision_maker_status,interest_level,confirmed_need,requested_scope,timeline,budget_context,proposal_requested,proposal_request_evidence,next_step,follow_up_on FROM discovery_records WHERE business_id=? ORDER BY interaction_date DESC,created_at DESC LIMIT 1',
  ).bind(businessId).first<CloserDiscovery>();
  if (!discovery) return c.json({ error: 'DISCOVERY_REQUIRED', message: 'CLOSER needs a real recorded customer discovery interaction.' }, 409);
  return c.json({ business, summary: buildCloserSummary(discovery) });
});

api.post('/crm/businesses/:id/field-visits', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const businessId = c.req.param('id');
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: 'INVALID_JSON' }, 400);
  const input = validateFieldVisitInput(body);
  if (!input) return c.json({
    error: 'INVALID_FIELD_VISIT',
    message: 'Check the visit date, outcome, short factual note and next step.',
  }, 400);

  const id = crypto.randomUUID();
  const payload = {
    field_visit_id:id,
    visit_date:input.visit_date,
    outcome:input.outcome,
    notes:input.notes,
    next_step:input.next_step,
  };
  const writes = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,id,'member',?,'field_visit_recorded',? FROM businesses WHERE id=?",
    ).bind(crypto.randomUUID(),actor.id,JSON.stringify(payload),businessId),
    c.env.DB.prepare(
      "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'field_visit_recorded','business',businessId,JSON.stringify({
      visit_date:input.visit_date,outcome:input.outcome,
    })),
  ]);
  if ((writes[0]?.meta?.changes ?? 0) === 0) return c.json({error:'BUSINESS_NOT_FOUND'},404);
  if ((writes[1]?.meta?.changes ?? 0) === 0) return c.json({error:'FIELD_VISIT_AUDIT_FAILED'},500);
  return c.json({
    id,
    business_id:businessId,
    visit_logged:true,
    contact_permission_changed:false,
    customer_contacted:false,
    discovery_created:false,
    proposal_created:false,
  },201);
});

api.get('/agents/pulse/reminders', async (c) => {
  if (!permits(c.get('member'), ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const report=await loadPulseReport(c.env.DB,new Date());
  return c.json({report});
});

api.post('/agents/pulse/reminders/:discoveryId/review', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const discoveryId = c.req.param('discoveryId');
  const current = await c.env.DB.prepare(
    `SELECT d.id,d.business_id,d.follow_up_on FROM discovery_records d
     WHERE d.id=? AND d.follow_up_on IS NOT NULL AND trim(d.follow_up_on)!=''
       AND NOT EXISTS (
         SELECT 1 FROM discovery_records newer
         WHERE newer.business_id=d.business_id
           AND (newer.interaction_date>d.interaction_date
             OR (newer.interaction_date=d.interaction_date AND newer.created_at>d.created_at)
             OR (newer.interaction_date=d.interaction_date AND newer.created_at=d.created_at AND newer.id>d.id))
       )`,
  ).bind(discoveryId).first<{id:string;business_id:string;follow_up_on:string}>();
  if (!current) return c.json({ error: 'FOLLOW_UP_NOT_CURRENT', message: 'Only the latest discovery with a recorded follow-up can be reviewed.' }, 409);

  const reviewedAt = new Date().toISOString();
  const eventId = crypto.randomUUID();
  const payload = JSON.stringify({
    discovery_record_id: discoveryId,
    follow_up_on: current.follow_up_on,
    reviewed_at: reviewedAt,
    review_type: 'internal_acknowledgement',
    customer_contacted: false,
    contact_permission_changed: false,
    outbound_sent: false,
  });
  const writes = await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO lead_events (id,business_id,actor_type,actor_id,event_type,payload_json)
       SELECT ?,?,'member',?,'pulse_follow_up_reviewed',?
       WHERE EXISTS (
         SELECT 1 FROM discovery_records d
         WHERE d.id=? AND d.business_id=? AND d.follow_up_on=?
           AND NOT EXISTS (
             SELECT 1 FROM discovery_records newer
             WHERE newer.business_id=d.business_id
               AND (newer.interaction_date>d.interaction_date
                 OR (newer.interaction_date=d.interaction_date AND newer.created_at>d.created_at)
                 OR (newer.interaction_date=d.interaction_date AND newer.created_at=d.created_at AND newer.id>d.id))
           )
       )
       AND NOT EXISTS (
         SELECT 1 FROM lead_events prior
         WHERE prior.business_id=? AND prior.event_type='pulse_follow_up_reviewed'
           AND json_extract(prior.payload_json,'$.discovery_record_id')=?
       )`,
    ).bind(eventId,current.business_id,actor.id,payload,discoveryId,current.business_id,current.follow_up_on,current.business_id,discoveryId),
    c.env.DB.prepare(
      `INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json)
       SELECT ?,?,'pulse_follow_up_reviewed','discovery_record',?,? WHERE changes() > 0`,
    ).bind(crypto.randomUUID(),actor.id,discoveryId,JSON.stringify({
      business_id: current.business_id,
      follow_up_on: current.follow_up_on,
      review_type: 'internal_acknowledgement',
      customer_contacted: false,
      contact_permission_changed: false,
      outbound_sent: false,
    })),
  ]);
  if ((writes[0]?.meta?.changes ?? 0) === 0) {
    return c.json({ error: 'FOLLOW_UP_CHANGED_OR_ALREADY_REVIEWED', message: 'This reminder changed or was already reviewed. Refresh PULSE before continuing.' }, 409);
  }
  if ((writes[1]?.meta?.changes ?? 0) === 0) return c.json({ error: 'FOLLOW_UP_AUDIT_FAILED' }, 500);
  return c.json({
    discovery_record_id: discoveryId,
    reviewed: true,
    reviewed_at: reviewedAt,
    customer_contacted: false,
    contact_permission_changed: false,
    outbound_sent: false,
  }, 201);
});

api.post('/crm/businesses/:id/discoveries', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const businessId = c.req.param('id');
  const business = await c.env.DB.prepare('SELECT id FROM businesses WHERE id=?').bind(businessId).first();
  if (!business) return c.json({ error: 'BUSINESS_NOT_FOUND' }, 404);
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: 'INVALID_JSON' }, 400);
  const input = validateDiscoveryInput(body);
  if (!input) return c.json({
    error: 'INVALID_DISCOVERY_RECORD',
    message: 'Check the meeting date, interaction details, confirmed need, next step and proposal-request evidence.',
  }, 400);

  const id = crypto.randomUUID();
  const discoveryPayload = {
    discovery_id:id,interaction_date:input.interaction_date,interaction_type:input.interaction_type,
    decision_maker_status:input.decision_maker_status,interest_level:input.interest_level,
    proposal_requested:input.proposal_requested,
  };
  const discoveryWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO discovery_records(id,business_id,recorded_by_member_id,interaction_date,interaction_type,decision_maker_status,interest_level,existing_digital_setup,confirmed_need,requested_scope,timeline,budget_context,proposal_requested,proposal_request_evidence,next_step,follow_up_on) SELECT ?,id,?,?,?,?,?,?,?,?,?,?,?,?,?,? FROM businesses WHERE id=?',
    ).bind(
      id,actor.id,input.interaction_date,input.interaction_type,input.decision_maker_status,
      input.interest_level,input.existing_digital_setup,input.confirmed_need,input.requested_scope,
      input.timeline,input.budget_context,input.proposal_requested?1:0,input.proposal_request_evidence,
      input.next_step,input.follow_up_on || null,businessId,
    ),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'customer_discovery_recorded',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),businessId,actor.id,JSON.stringify(discoveryPayload)),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'customer_discovery_recorded','discovery_record',id,JSON.stringify({
      business_id:businessId,proposal_requested:input.proposal_requested,
    })),
  ]);
  if ((discoveryWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'BUSINESS_NOT_FOUND'},404);
  return c.json({ id, business_id:businessId, proposal_created:false, message_sent:false },201);
});

api.patch('/crm/businesses/:id', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const id = c.req.param('id');
  const current = await c.env.DB.prepare('SELECT * FROM businesses WHERE id=?').bind(id).first<Record<string,unknown>>();
  if (!current) return c.json({ error: 'BUSINESS_NOT_FOUND' }, 404);
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: 'INVALID_JSON' }, 400);
  const updates: string[] = [];
  const values: (string | null)[] = [];
  let nextNormalizedName = String(current.normalized_name ?? current.name ?? '').trim().toLowerCase();
  let nextDomain = typeof current.domain === 'string' ? current.domain : null;
  let nextCity = typeof current.city === 'string' ? current.city : null;
  const nextCountry = typeof current.country_code === 'string' ? current.country_code : 'PK';
  if (body.name !== undefined) {
    if (!validText(body.name, 2, 120)) return c.json({ error: 'INVALID_BUSINESS_NAME' }, 400);
    updates.push('name=?','normalized_name=?'); values.push(body.name.trim(),body.name.trim().toLowerCase());
    nextNormalizedName = body.name.trim().toLowerCase();
  }
  if (body.industry !== undefined) {
    if (!validText(body.industry, 2, 80)) return c.json({ error: 'INVALID_INDUSTRY' }, 400);
    updates.push('industry=?'); values.push(body.industry.trim());
  }
  if (body.city !== undefined) {
    if (body.city !== null && !validText(body.city, 2, 100)) return c.json({ error: 'INVALID_CITY' }, 400);
    updates.push('city=?'); values.push(typeof body.city === 'string' ? body.city.trim() : null);
    nextCity = typeof body.city === 'string' ? body.city.trim() : null;
  }
  if (body.website_url !== undefined) {
    const website = parseWebsite(body.website_url);
    if (!website) return c.json({ error: 'INVALID_WEBSITE_URL' }, 400);
    updates.push('website_url=?','domain=?'); values.push(website.url,website.domain);
    nextDomain = website.domain;
  }
  if (body.pipeline_stage !== undefined) {
    const transitionError=validateManualPipelineTransition(String(current.pipeline_stage||''),body.pipeline_stage,stages);
    if (transitionError==='INVALID_PIPELINE_STAGE') return c.json({error:transitionError},400);
    if (transitionError==='PAYMENT_VERIFICATION_REQUIRED') return c.json({
      error:transitionError,
      message:'A deal can only be marked won after customer acceptance and Owner-verified cleared payment evidence.',
    },409);
    if (transitionError==='CUSTOMER_ACCEPTANCE_REQUIRED') return c.json({
      error:transitionError,
      message:'The Proposal stage is recorded only when a customer accepts an approved proposal in writing.',
    },409);
    if (transitionError==='PIPELINE_STAGE_LOCKED') return c.json({
      error:transitionError,
      message:'Accepted-proposal and won stages are workflow-controlled; use the proposal, acceptance or payment-verification workflow instead of editing them manually.',
    },409);
    updates.push('pipeline_stage=?'); values.push(body.pipeline_stage as string);
  }
  if (body.priority !== undefined) {
    if (typeof body.priority !== 'string' || !priorities.has(body.priority)) return c.json({ error: 'INVALID_PRIORITY' }, 400);
    updates.push('priority=?'); values.push(body.priority);
  }
  if (!updates.length) return c.json({ error: 'NO_CHANGES' }, 400);
  updates.push('updated_at=CURRENT_TIMESTAMP');
  values.push(id);
  const nextStage = typeof body.pipeline_stage === 'string' ? body.pipeline_stage : current.pipeline_stage;
  const expectedCurrentStage = String(current.pipeline_stage ?? '');
  const stageCompareAndSet = body.pipeline_stage !== undefined ? ' AND pipeline_stage=?' : '';
  const duplicateGuard = " AND NOT EXISTS (SELECT 1 FROM businesses AS other WHERE other.id != businesses.id AND ((? IS NOT NULL AND other.domain=?) OR (other.normalized_name=? AND COALESCE(other.city,'')=COALESCE(?,'') AND other.country_code=?)))";
  const updateBindings = body.pipeline_stage !== undefined ? [...values,expectedCurrentStage] : [...values];
  updateBindings.push(nextDomain,nextDomain,nextNormalizedName,nextCity,nextCountry);
  const updateStatements = [
    c.env.DB.prepare('UPDATE businesses SET ' + updates.join(',') + ' WHERE id=?' + stageCompareAndSet + duplicateGuard).bind(...updateBindings),
  ];
  if (nextStage !== current.pipeline_stage) {
    updateStatements.push(c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'stage_changed',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),id,actor.id,JSON.stringify({from:current.pipeline_stage,to:nextStage})));
  }
  updateStatements.push(c.env.DB.prepare(
    "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
  ).bind(crypto.randomUUID(),actor.id,'business_updated','business',id,JSON.stringify({fields:Object.keys(body)})));
  const updateWrites = await c.env.DB.batch(updateStatements);
  if ((updateWrites[0]?.meta?.changes ?? 0) === 0) {
    const duplicate = await c.env.DB.prepare(
      "SELECT id FROM businesses WHERE id != ? AND ((? IS NOT NULL AND domain=?) OR (normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?)) LIMIT 1",
    ).bind(id,nextDomain,nextDomain,nextNormalizedName,nextCity,nextCountry).first<{id:string}>();
    if (duplicate) return c.json({error:'POSSIBLE_DUPLICATE',existing_id:duplicate.id},409);
    if (body.pipeline_stage !== undefined) return c.json({
      error:'PIPELINE_STAGE_CONFLICT',
      message:'The business stage changed while this update was being prepared. Refresh the record and use the evidence-backed proposal or payment workflow.',
    },409);
    return c.json({error:'BUSINESS_NOT_FOUND'},404);
  }
  return c.json({ success: true });
});


api.post('/crm/businesses/:id/contacts', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const businessId = c.req.param('id');
  const business = await c.env.DB.prepare('SELECT id FROM businesses WHERE id=?').bind(businessId).first();
  if (!business) return c.json({ error: 'BUSINESS_NOT_FOUND' }, 404);
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: 'INVALID_JSON' }, 400);
  const email = typeof body.business_email === 'string' && body.business_email.trim()
    ? body.business_email.trim().toLowerCase()
    : null;
  const phone = typeof body.business_phone === 'string' && body.business_phone.trim()
    ? body.business_phone.trim()
    : null;
  if (!email && !phone) return c.json({ error: 'BUSINESS_EMAIL_OR_PHONE_REQUIRED' }, 400);
  if (email && !validEmail(email)) return c.json({ error: 'INVALID_BUSINESS_EMAIL' }, 400);
  if (phone && (phone.length < 7 || phone.length > 40)) return c.json({ error: 'INVALID_BUSINESS_PHONE' }, 400);
  if (body.display_name !== undefined && body.display_name !== null && !validText(body.display_name, 2, 120)) return c.json({ error: 'INVALID_CONTACT_NAME' }, 400);
  if (body.role_title !== undefined && body.role_title !== null && !validText(body.role_title, 2, 100)) return c.json({ error: 'INVALID_CONTACT_ROLE' }, 400);
  let sourceUrl: string | null = null;
  if (body.public_source_url !== undefined && body.public_source_url !== null && body.public_source_url !== '') {
    if (typeof body.public_source_url !== 'string' || body.public_source_url.length > 500) return c.json({ error: 'INVALID_SOURCE_URL' }, 400);
    try {
      const parsed = new URL(body.public_source_url);
      if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.') || parsed.username || parsed.password) {
        return c.json({ error: 'SOURCE_URL_MUST_BE_HTTPS' }, 400);
      }
      sourceUrl = parsed.toString();
    } catch { return c.json({ error: 'INVALID_SOURCE_URL' }, 400); }
  }
  const id = crypto.randomUUID();
  let contactWrites;
  try {
    contactWrites = await c.env.DB.batch([
      c.env.DB.prepare(
        'INSERT INTO contacts(id,business_id,display_name,role_title,business_email,business_phone,public_source_url) SELECT ?,id,?,?,?,?,? FROM businesses WHERE id=? AND NOT EXISTS (SELECT 1 FROM contacts WHERE business_id=? AND ((? IS NOT NULL AND lower(business_email)=lower(?)) OR (? IS NOT NULL AND business_phone=?)))',
      ).bind(
        id,
        typeof body.display_name === 'string' ? body.display_name.trim() : null,
        typeof body.role_title === 'string' ? body.role_title.trim() : null,
        email,phone,sourceUrl,businessId,businessId,email,email,phone,phone,
      ),
      c.env.DB.prepare(
        "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'contact_added',? WHERE changes() > 0",
      ).bind(crypto.randomUUID(),businessId,actor.id,JSON.stringify({contact_id:id,has_email:!!email,has_phone:!!phone})),
      c.env.DB.prepare(
        "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
      ).bind(crypto.randomUUID(),actor.id,'contact_added','contact',id,JSON.stringify({business_id:businessId})),
    ]);
  } catch { return c.json({ error: 'CONTACT_CREATE_CONFLICT' }, 409); }
  if ((contactWrites[0]?.meta?.changes ?? 0) === 0) {
    const duplicate = await c.env.DB.prepare(
      'SELECT id FROM contacts WHERE business_id=? AND ((? IS NOT NULL AND lower(business_email)=lower(?)) OR (? IS NOT NULL AND business_phone=?)) LIMIT 1',
    ).bind(businessId,email,email,phone,phone).first<{id:string}>();
    if (duplicate) return c.json({error:'CONTACT_ALREADY_EXISTS'},409);
    return c.json({error:'BUSINESS_NOT_FOUND'},404);
  }
  return c.json({id,business_id:businessId,contact_permission:'unknown'},201);
});

api.post('/crm/businesses/:id/sources', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const businessId = c.req.param('id');
  const business = await c.env.DB.prepare('SELECT id FROM businesses WHERE id=?').bind(businessId).first();
  if (!business) return c.json({ error: 'BUSINESS_NOT_FOUND' }, 404);
  const body = await readJsonObject(c.req.raw);
  if (!body || !validText(body.source_name,2,120) || !validText(body.collection_method,3,50)) {
    return c.json({ error: 'SOURCE_NAME_AND_METHOD_REQUIRED' }, 400);
  }
  if (typeof body.source_url !== 'string' || body.source_url.length > 1000) return c.json({ error: 'SOURCE_URL_REQUIRED' }, 400);
  let sourceUrl: URL;
  try {
    sourceUrl = new URL(body.source_url);
    if (!['https:','http:'].includes(sourceUrl.protocol) || !sourceUrl.hostname.includes('.') || sourceUrl.username || sourceUrl.password) {
      return c.json({ error: 'INVALID_SOURCE_URL' }, 400);
    }
    sourceUrl.hash = '';
  } catch { return c.json({ error: 'INVALID_SOURCE_URL' }, 400); }
  if (!['manual','owner_provided','permitted_public_page','referral'].includes(body.collection_method)) {
    return c.json({ error: 'INVALID_COLLECTION_METHOD' }, 400);
  }
  if (body.evidence_summary !== undefined && body.evidence_summary !== null && (typeof body.evidence_summary !== 'string' || body.evidence_summary.length > 2000)) {
    return c.json({ error: 'INVALID_EVIDENCE_SUMMARY' }, 400);
  }
  let registryId: string|null = null;
  if (body.registry_id !== undefined && body.registry_id !== null && body.registry_id !== '') {
    if (typeof body.registry_id !== 'string') return c.json({ error: 'INVALID_REGISTRY_ID' }, 400);
    const registry = await c.env.DB.prepare(
      "SELECT id,base_url,status FROM source_registry WHERE id=?",
    ).bind(body.registry_id).first<{id:string;base_url:string;status:string}>();
    if (!registry || registry.status !== 'approved') return c.json({ error: 'REGISTRY_SOURCE_NOT_APPROVED' }, 409);
    try {
      const normalizedApprovedBase = normalizeCredentialFreeHttpsUrl(registry.base_url);
      if (!normalizedApprovedBase) return c.json({ error: 'INVALID_REGISTRY_BASE_URL' }, 400);
      const approvedBase = new URL(normalizedApprovedBase);
      if (sourceUrl.hostname !== approvedBase.hostname && !sourceUrl.hostname.endsWith('.' + approvedBase.hostname)) {
        return c.json({ error: 'SOURCE_URL_DOMAIN_MISMATCH' }, 400);
      }
    } catch { return c.json({ error: 'INVALID_REGISTRY_BASE_URL' }, 400); }
    registryId = registry.id;
  }
  const id = crypto.randomUUID();
  const sourceWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO sources(id,business_id,source_url,source_name,collection_method,evidence_summary,status,registry_id) SELECT ?,id,?,?,?,?,'unverified',? FROM businesses WHERE id=?",
    ).bind(
      id,sourceUrl.toString(),body.source_name.trim(),body.collection_method,
      typeof body.evidence_summary === 'string' ? body.evidence_summary.trim() : null,
      registryId,businessId,
    ),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'source_added',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),businessId,actor.id,JSON.stringify({source_id:id,status:'unverified'})),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'source_added','source',id,JSON.stringify({business_id:businessId,method:body.collection_method})),
  ]);
  if ((sourceWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'BUSINESS_NOT_FOUND'},404);
  return c.json({id,business_id:businessId,status:'unverified'},201);
});

api.patch('/crm/businesses/:id/sources/:sourceId/review', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error: 'OWNER_REQUIRED' }, 403);
  const businessId = c.req.param('id');
  const sourceId = c.req.param('sourceId');
  const source = await c.env.DB.prepare(
    'SELECT id,business_id,status,evidence_summary FROM sources WHERE id=? AND business_id=?',
  ).bind(sourceId,businessId).first<{id:string;business_id:string;status:string;evidence_summary:string|null}>();
  if (!source) return c.json({ error: 'SOURCE_NOT_FOUND' }, 404);
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: 'INVALID_JSON' }, 400);
  if (body.status === source.status) return c.json({ error: 'SOURCE_REVIEW_ALREADY_RECORDED' }, 409);
  if (body.evidence_summary !== undefined && (typeof body.evidence_summary !== 'string' || body.evidence_summary.trim().length > 2000)) {
    return c.json({error:'INVALID_SOURCE_EVIDENCE_SUMMARY'},400);
  }
  const evidenceSummary = body.evidence_summary === undefined
    ? source.evidence_summary
    : typeof body.evidence_summary === 'string' ? body.evidence_summary.trim() : null;
  const review = validateSourceReview({status:body.status,review_note:body.review_note,evidence_summary:evidenceSummary});
  if (!review) return c.json({ error: 'INVALID_SOURCE_REVIEW', message: 'Choose verified or rejected, write a review note of at least 12 characters, and provide a specific evidence summary of at least 20 characters before marking verified.' }, 400);
  const reviewWrites = await c.env.DB.batch([
    c.env.DB.prepare('UPDATE sources SET status=?,evidence_summary=? WHERE id=? AND business_id=? AND status=?')
      .bind(review.status,evidenceSummary,sourceId,businessId,source.status),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'source_reviewed',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),businessId,actor.id,JSON.stringify({source_id:sourceId,status:review.status,review_note:review.review_note})),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'source_reviewed','source',sourceId,JSON.stringify({business_id:businessId,status:review.status})),
  ]);
  if ((reviewWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'SOURCE_REVIEW_CONFLICT'},409);
  return c.json({success:true,source_id:sourceId,status:review.status,reviewed_at:new Date().toISOString()});
});

api.post('/crm/businesses/:id/sources/:sourceId/inspect', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({error:'OWNER_REQUIRED'},403);
  const businessId = c.req.param('id');
  const sourceId = c.req.param('sourceId');
  const source = await c.env.DB.prepare(
    'SELECT id,business_id,source_url,collection_method,status FROM sources WHERE id=? AND business_id=?',
  ).bind(sourceId,businessId).first<{id:string;business_id:string;source_url:string;collection_method:string;status:string}>();
  if (!source) return c.json({error:'SOURCE_NOT_FOUND'},404);
  if (source.status === 'rejected') return c.json({error:'SOURCE_REJECTED'},409);
  if (source.collection_method !== 'permitted_public_page') {
    return c.json({error:'PERMITTED_PUBLIC_PAGE_REQUIRED',message:'Only a source explicitly recorded as a permitted public page can be inspected.'},409);
  }

  const registry = await c.env.DB.prepare(
    "SELECT id,base_url,terms_url FROM source_registry WHERE source_type='official_website' AND access_method='manual_research' AND status='approved' AND automation_allowed=0 AND terms_url IS NOT NULL AND approved_by_member_id IS NOT NULL AND reviewed_at IS NOT NULL AND length(trim(COALESCE(review_notes,'')))>=40 ORDER BY reviewed_at DESC LIMIT 100",
  ).all<{id:string;base_url:string;terms_url:string|null}>();
  const approved = (registry.results || []).find((item) => normalizeCredentialFreeHttpsUrl(item.terms_url) !== null && validateLensWebsiteTarget(source.source_url,item.base_url) !== null);
  if (!approved) {
    return c.json({
      error:'OWNER_APPROVED_WEBSITE_SOURCE_REQUIRED',
      message:'Register this exact HTTPS website host as an official website with manual research access, review its terms, then approve manual use in Source Registry. Automated discovery remains disabled.',
    },409);
  }

  let inspection;
  try {
    inspection = await inspectLensWebsite(source.source_url,approved.base_url);
  } catch (error) {
    if (error instanceof LensWebsiteInspectionError) {
      return c.json({error:error.code,message:error.message},error.httpStatus as 409|413|415|502|504);
    }
    return c.json({error:'LENS_INSPECTION_FAILED',message:'The public page could not be inspected.'},502);
  }

  const payload = {
    source_id:sourceId,
    registry_source_id:approved.id,
    business_id:businessId,
    inspection,
  };
  const writes = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) VALUES(?,?,'member',?,'lens_website_inspection',?)",
    ).bind(crypto.randomUUID(),businessId,actor.id,JSON.stringify(payload)),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) VALUES(?,?,?,?,?,?)",
    ).bind(crypto.randomUUID(),actor.id,'lens_website_inspection','source',sourceId,JSON.stringify({
      business_id:businessId,registry_source_id:approved.id,http_status:inspection.http_status,
      page_bytes:inspection.page_bytes,heading_count:inspection.headings.length,
    })),
  ]);
  if ((writes[0]?.meta?.changes ?? 0) === 0 || (writes[1]?.meta?.changes ?? 0) === 0) {
    return c.json({error:'LENS_INSPECTION_AUDIT_FAILED'},500);
  }
  return c.json({inspection:payload,notes:[
    'One owner-selected HTML page was inspected; links were not followed.',
    'The report records visible metadata/signals only and does not infer demand, intent, budget, consent or service need.',
    'No lead, score, CRM priority, proposal, task, message or customer contact was created.',
  ]});
});

api.post('/crm/businesses/:id/sources/:sourceId/review-brief', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({error:'OWNER_REQUIRED'},403);
  const businessId = c.req.param('id');
  const sourceId = c.req.param('sourceId');
  const source = await c.env.DB.prepare(
    'SELECT id,business_id,source_url,status FROM sources WHERE id=? AND business_id=?',
  ).bind(sourceId,businessId).first<{id:string;business_id:string;source_url:string;status:string}>();
  if (!source) return c.json({error:'SOURCE_NOT_FOUND'},404);
  if (source.status === 'rejected') return c.json({error:'SOURCE_REJECTED'},409);
  const business = await c.env.DB.prepare(
    'SELECT name FROM businesses WHERE id=?',
  ).bind(businessId).first<{name:string}>();
  if (!business) return c.json({error:'BUSINESS_NOT_FOUND'},404);
  const saved = await c.env.DB.prepare(
    "SELECT payload_json FROM lead_events WHERE business_id=? AND event_type='lens_website_inspection' AND json_extract(payload_json,'$.source_id')=? ORDER BY created_at DESC LIMIT 1",
  ).bind(businessId,sourceId).first<{payload_json:string}>();
  if (!saved) return c.json({error:'LENS_INSPECTION_REQUIRED',message:'Inspect this approved page once before generating an internal review brief.'},409);
  let inspection: LensWebsiteInspection;
  try {
    const payload = JSON.parse(saved.payload_json) as {source_id?:unknown;inspection?:unknown};
    if (payload.source_id !== sourceId || !payload.inspection || typeof payload.inspection !== 'object') {
      return c.json({error:'LENS_INSPECTION_RECORD_INVALID'},409);
    }
    const candidate = payload.inspection as Partial<LensWebsiteInspection>;
    if (typeof candidate.fetched_at !== 'string' || typeof candidate.title !== 'string' && candidate.title !== null ||
        typeof candidate.description !== 'string' && candidate.description !== null ||
        !Array.isArray(candidate.headings) || typeof candidate.has_mobile_viewport !== 'boolean' ||
        typeof candidate.has_structured_data !== 'boolean' ||
        (candidate.has_open_graph !== undefined && (
          typeof candidate.has_open_graph.title !== 'boolean' || typeof candidate.has_open_graph.description !== 'boolean' ||
          typeof candidate.has_open_graph.image !== 'boolean'
        )) ||
        (candidate.h1_count !== undefined && typeof candidate.h1_count !== 'number') ||
        (candidate.image_count !== undefined && typeof candidate.image_count !== 'number') ||
        (candidate.images_without_alt !== undefined && typeof candidate.images_without_alt !== 'number') ||
        typeof candidate.has_contact_link !== 'boolean' || typeof candidate.has_whatsapp_link !== 'boolean' ||
        typeof candidate.noindex !== 'boolean') {
      return c.json({error:'LENS_INSPECTION_RECORD_INVALID'},409);
    }
    inspection = candidate as LensWebsiteInspection;
  } catch {
    return c.json({error:'LENS_INSPECTION_RECORD_INVALID'},409);
  }
  const brief = buildLensReviewBrief({
    business_name:business.name,
    source_id:sourceId,
    source_url:source.source_url,
    inspection,
    generated_at:new Date().toISOString(),
  });
  const payloadJson = JSON.stringify(brief);
  const writes = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) VALUES(?,?,'member',?,'lens_internal_review_brief_created',?)",
    ).bind(crypto.randomUUID(),businessId,actor.id,payloadJson),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) VALUES(?,?,?,?,?,?)",
    ).bind(crypto.randomUUID(),actor.id,'lens_internal_review_brief_created','source',sourceId,JSON.stringify({
      business_id:businessId,inspection_fetched_at:inspection.fetched_at,finding_count:brief.findings.length,
      customer_message_created:false,score_or_priority_changed:false,
    })),
  ]);
  if ((writes[0]?.meta?.changes ?? 0) === 0 || (writes[1]?.meta?.changes ?? 0) === 0) {
    return c.json({error:'LENS_REVIEW_BRIEF_AUDIT_FAILED'},500);
  }
  return c.json({brief,notes:[
    'Internal Owner review only; this is not a customer-facing proposal, quote or message.',
    'Confirm each observation with the business before discussing any service.',
    'No score, priority, task, deal, contact permission or outbound action was changed.',
  ]},201);
});

api.post('/crm/businesses/:id/score', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin','operator'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const businessId = c.req.param('id');
  const business = await c.env.DB.prepare('SELECT id FROM businesses WHERE id=?').bind(businessId).first();
  if (!business) return c.json({ error: 'BUSINESS_NOT_FOUND' }, 404);
  const body = await readJsonObject(c.req.raw);
  const fields = ['needFit','businessPotential','digitalGap','contactability','marketFit'] as const;
  if (!body || fields.some(field => typeof body[field] !== 'number' || !Number.isFinite(body[field]) || Number(body[field]) < 0 || Number(body[field]) > 100)) {
    return c.json({ error: 'ALL_SCORE_FACTORS_MUST_BE_NUMBERS_FROM_0_TO_100' }, 400);
  }
  if (!hasCompleteLeadEvidence(body.evidence)) {
    return c.json({ error: 'EVIDENCE_REQUIRED_FOR_EACH_SCORE_FACTOR', message: 'Add an evidence note or reference of at least 8 characters for all five factors. Unknown or unverified signals should not be guessed.' }, 400);
  }
  const evidence = body.evidence;
  const factors = {
    needFit:Number(body.needFit),
    businessPotential:Number(body.businessPotential),
    digitalGap:Number(body.digitalGap),
    contactability:Number(body.contactability),
    marketFit:Number(body.marketFit),
  };
  const score = Math.round(
    factors.needFit * 0.30 + factors.businessPotential * 0.25 +
    factors.digitalGap * 0.20 + factors.contactability * 0.15 +
    factors.marketFit * 0.10
  );
  const priority = score >= 80 ? 'high' : score >= 55 ? 'medium' : 'low';
  const id = crypto.randomUUID();
  const evidenceNotes = Object.fromEntries(fields.map(field => [field, String((evidence as Record<string,unknown>)[field]).trim()]));
  const explanation = 'Weighted research-fit score: need fit 30%, business potential 25%, observable digital gap 20%, contactability 15%, market fit 10%. Evidence notes are user-entered and are not independently verified. Contactability is not marketing consent. This score is not verified buying intent.';
  const factorSnapshot = JSON.stringify({scores:factors,evidence:evidenceNotes});
  const eventId = crypto.randomUUID();
  const eventPayload = JSON.stringify({score,priority,factors,evidence:evidenceNotes});
  const scoreWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      'INSERT INTO lead_scores(id,business_id,score,priority,factors_json,explanation) SELECT ?,id,?,?,?,? FROM businesses WHERE id=?',
    ).bind(id,score,priority,factorSnapshot,explanation,businessId),
    c.env.DB.prepare(
      'UPDATE businesses SET priority=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes() > 0',
    ).bind(priority,businessId),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'lead_scored',? WHERE changes() > 0",
    ).bind(eventId,businessId,actor.id,eventPayload),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'lead_scored','business',businessId,JSON.stringify({score,priority,evidence_factor_count:fields.length})),
  ]);
  if ((scoreWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'BUSINESS_NOT_FOUND'},404);
  return c.json({score,priority,factors,evidence:evidenceNotes,explanation},201);
});

api.post('/crm/contacts/:id/permissions', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error: 'OWNER_REQUIRED' }, 403);
  const contactId = c.req.param('id');
  const contact = await c.env.DB.prepare('SELECT id,business_id,business_email,business_phone,public_source_url FROM contacts WHERE id=?').bind(contactId).first<{id:string;business_id:string;business_email:string|null;business_phone:string|null;public_source_url:string|null}>();
  if (!contact) return c.json({ error: 'CONTACT_NOT_FOUND' }, 404);
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error: 'INVALID_JSON' }, 400);
  if (!hasOwnerVerifiedPermissionAttestation(body)) return c.json({
    error: 'OWNER_PERMISSION_ATTESTATION_REQUIRED',
    message: 'The owner must confirm that explicit, current permission was independently verified for this exact contact, channel and purpose.',
  }, 400);
  const permissionChannel = typeof body.channel === 'string' ? body.channel : '';
  if (!['email','whatsapp','phone','website_chat'].includes(permissionChannel)) return c.json({ error: 'INVALID_PERMISSION_CHANNEL' }, 400);
  if (!validText(body.purpose,3,120) || !validText(body.evidence_ref,8,500)) return c.json({ error: 'PURPOSE_AND_EVIDENCE_REFERENCE_REQUIRED' }, 400);
  if (!contactSupportsPermissionChannel(contact, permissionChannel)) {
    if (permissionChannel === 'email') return c.json({ error: 'CONTACT_HAS_NO_EMAIL_FOR_THIS_CHANNEL' }, 400);
    if (permissionChannel === 'whatsapp' || permissionChannel === 'phone') return c.json({ error: 'CONTACT_HAS_NO_PHONE_FOR_THIS_CHANNEL' }, 400);
    return c.json({ error: 'CONTACT_HAS_NO_SOURCE_FOR_THIS_CHANNEL' }, 400);
  }
  const contactFingerprint = await createContactFingerprint({
    channel: permissionChannel,
    email: contact.business_email,
    phone: contact.business_phone,
    contact_id: contact.id,
  });
  if (!contactFingerprint) return c.json({
    error: 'CONTACT_FINGERPRINT_UNAVAILABLE',
    message: 'A safe channel-specific contact fingerprint could not be generated; no permission was recorded.',
  }, 409);
  const activeSuppression = await c.env.DB.prepare(
    'SELECT id FROM suppression_list WHERE contact_fingerprint=? AND channel=? LIMIT 1',
  ).bind(contactFingerprint, permissionChannel).first<{id:string}>();
  if (activeSuppression) return c.json({
    error: 'CONTACT_CHANNEL_SUPPRESSED',
    channel: permissionChannel,
    message: 'This channel is suppressed. Remove the suppression only after verified re-consent with evidence before recording a new permission.',
  }, 409);
  const permissionId = crypto.randomUUID();
  const permissionMetadata = {channel:permissionChannel,purpose:body.purpose.trim(),owner_attested_explicit_permission:true};
  // The conditional insert closes the race between duplicate-check requests. changes() gates both audit writes.
  const permissionWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO contact_permissions(id,contact_id,channel,purpose,evidence_ref,status,captured_at) SELECT ?,?,?,?,?, 'granted',CURRENT_TIMESTAMP WHERE NOT EXISTS (SELECT 1 FROM contact_permissions WHERE contact_id=? AND channel=? AND purpose=? AND status='granted' AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)) AND NOT EXISTS (SELECT 1 FROM suppression_list WHERE contact_fingerprint=? AND channel=?)",
    ).bind(permissionId,contactId,permissionChannel,body.purpose.trim(),body.evidence_ref.trim(),contactId,permissionChannel,body.purpose.trim(),contactFingerprint,permissionChannel),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'permission_evidence_recorded',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),contact.business_id,actor.id,JSON.stringify({contact_id:contactId,...permissionMetadata})),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'contact_permission_recorded','contact_permission',permissionId,JSON.stringify({channel:permissionChannel,purpose:body.purpose.trim(),owner_attested_explicit_permission:true})),
  ]);
  if ((permissionWrites[0]?.meta?.changes ?? 0) === 0) {
    const suppressionAfterConflict = await c.env.DB.prepare(
      'SELECT id FROM suppression_list WHERE contact_fingerprint=? AND channel=? LIMIT 1',
    ).bind(contactFingerprint,permissionChannel).first<{id:string}>();
    if (suppressionAfterConflict) return c.json({
      error: 'CONTACT_CHANNEL_SUPPRESSED',
      channel: permissionChannel,
      message: 'This channel is suppressed. Remove the suppression only after verified re-consent with evidence before recording a new permission.',
    }, 409);
    return c.json({ error: 'CURRENT_PERMISSION_ALREADY_RECORDED' }, 409);
  }
  return c.json({id:permissionId,status:'granted'},201);
});

api.patch('/crm/contacts/:id/permissions/:permissionId/withdraw', async (c) => {
  const actor = c.get('member');
  if (!permits(actor, ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const permissionId = c.req.param('permissionId');
  const record = await c.env.DB.prepare(
    'SELECT cp.id,c.business_id,cp.channel,cp.status,cp.revoked_at FROM contact_permissions cp JOIN contacts c ON c.id=cp.contact_id WHERE cp.id=? AND cp.contact_id=?',
  ).bind(permissionId,c.req.param('id')).first<{id:string;business_id:string;channel:string;status:string;revoked_at:string|null}>();
  if (!record) return c.json({ error: 'PERMISSION_RECORD_NOT_FOUND' }, 404);
  if (record.status !== 'granted' || record.revoked_at) return c.json({ error: 'PERMISSION_ALREADY_WITHDRAWN' }, 409);
  // A conditional update and changes()-guarded events avoid duplicate withdrawal audit rows under concurrency.
  const withdrawalWrites = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE contact_permissions SET status='withdrawn',revoked_at=CURRENT_TIMESTAMP WHERE id=? AND contact_id=? AND status='granted' AND revoked_at IS NULL")
      .bind(permissionId,c.req.param('id')),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'permission_withdrawn',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),record.business_id,actor.id,JSON.stringify({permission_id:permissionId,channel:record.channel})),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'contact_permission_withdrawn','contact_permission',permissionId,JSON.stringify({channel:record.channel})),
  ]);
  if ((withdrawalWrites[0]?.meta?.changes ?? 0) === 0) return c.json({ error: 'PERMISSION_ALREADY_WITHDRAWN' }, 409);
  return c.json({success:true});
});


api.post('/compliance/privacy/deletion-preview', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const body=await readJsonObject(c.req.raw);
  if(!body || !validText(body.business_id,8,100)) return c.json({error:'BUSINESS_ID_REQUIRED'},400);
  const businessId=body.business_id.trim();
  const business=await c.env.DB.prepare('SELECT id,name FROM businesses WHERE id=?').bind(businessId).first<{id:string;name:string}>();
  if(!business) return c.json({error:'BUSINESS_NOT_FOUND'},404);
  const db=c.env.DB;
  const [contacts,permissions,sources,leadScores,leadEvents,conversations,messages,discoveries,proposals,deals,campaignLeads,importBatches,possibleAgentTasks,possibleAgentRuns,possibleApprovals,businessAuditEvents]=await Promise.all([
    db.prepare('SELECT COUNT(*) AS total FROM contacts WHERE business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM contact_permissions cp JOIN contacts ct ON ct.id=cp.contact_id WHERE ct.business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM sources WHERE business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM lead_scores WHERE business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM lead_events WHERE business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM conversations WHERE business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM messages m JOIN conversations cv ON cv.id=m.conversation_id WHERE cv.business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM discovery_records WHERE business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM proposals WHERE business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM deals WHERE business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(*) AS total FROM campaign_leads WHERE business_id=?').bind(businessId).first<{total:number}>(),
    db.prepare('SELECT COUNT(DISTINCT lib.id) AS total FROM lead_import_batches lib JOIN businesses b ON b.import_batch_id=lib.id WHERE b.id=?').bind(businessId).first<{total:number}>(),
    db.prepare("SELECT COUNT(*) AS total FROM tasks WHERE input_json LIKE '%' || ? || '%' OR COALESCE(output_json,'') LIKE '%' || ? || '%'").bind(businessId,businessId).first<{total:number}>(),
    db.prepare("SELECT COUNT(*) AS total FROM agent_runs ar JOIN tasks t ON t.id=ar.task_id WHERE t.input_json LIKE '%' || ? || '%' OR COALESCE(t.output_json,'') LIKE '%' || ? || '%'").bind(businessId,businessId).first<{total:number}>(),
    db.prepare("SELECT COUNT(*) AS total FROM approvals ap JOIN tasks t ON t.id=ap.task_id WHERE t.input_json LIKE '%' || ? || '%' OR COALESCE(t.output_json,'') LIKE '%' || ? || '%'").bind(businessId,businessId).first<{total:number}>(),
    db.prepare("SELECT COUNT(*) AS total FROM audit_log WHERE entity_type='business' AND entity_id=?").bind(businessId).first<{total:number}>(),
  ]);
  const counts={
    contacts:contacts?.total||0,contact_permissions:permissions?.total||0,sources:sources?.total||0,
    lead_scores:leadScores?.total||0,lead_events:leadEvents?.total||0,conversations:conversations?.total||0,
    messages:messages?.total||0,discovery_records:discoveries?.total||0,proposals:proposals?.total||0,
    deals:deals?.total||0,campaign_leads:campaignLeads?.total||0,import_batches:importBatches?.total||0,
    possible_agent_tasks:possibleAgentTasks?.total||0,possible_agent_runs:possibleAgentRuns?.total||0,
    possible_approvals:possibleApprovals?.total||0,business_audit_events:businessAuditEvents?.total||0,
  };
  const notes=[
    'Dry-run only: no rows were inserted, updated or deleted. Message bodies and contact details are not returned.',
    'No automatic retention or deletion policy is configured by this preview; a separate Owner-approved retention workflow is still required.',
    'Imported CSV provenance batch references are counted, but the import batch itself may include other businesses and must not be blindly deleted.',
    'Agent task, run and approval counts use a possible business-ID text match in JSON payloads; inspect these shared records manually because substring matching can produce false positives and does not prove ownership.',
    'The suppression list is workspace-wide and fingerprint-based rather than linked to one business; its entries require a separate privacy review and must not be cleared as part of a business-only request.',
  ];
  if(counts.proposals>0||counts.deals>0) notes.push('Proposal and deal records reference this business without cascading deletion; financial records require a separate retention review.');
  if(counts.messages>0) notes.push('Conversation messages may contain personal data; any future deletion must define and verify a redaction or retention plan.');
  return c.json({business,counts,protected_financial_records:counts.proposals+counts.deals,deletion_supported:false,manual_review_required:true,notes});
});

api.get('/compliance/sources', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const result = await c.env.DB.prepare(
    'SELECT id,name,base_url,source_type,terms_url,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes,created_at,updated_at FROM source_registry ORDER BY created_at DESC',
  ).all();
  const sources = (result.results || []).map((source) => {
    const safeBaseUrl = normalizeCredentialFreeHttpsUrl(source.base_url);
    const storedTermsUrl = typeof source.terms_url === 'string' && source.terms_url.trim()
      ? source.terms_url
      : null;
    const safeTermsUrl = storedTermsUrl ? normalizeCredentialFreeHttpsUrl(storedTermsUrl) : null;
    const urlValidationError = !safeBaseUrl || (storedTermsUrl !== null && !safeTermsUrl);
    return {
      ...source,
      base_url: safeBaseUrl || '',
      terms_url: safeTermsUrl,
      automation_allowed: urlValidationError ? 0 : source.automation_allowed,
      url_validation_error: urlValidationError,
    };
  });
  return c.json({ sources });
});

api.post('/compliance/sources', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const body=await readJsonObject(c.req.raw);
  if(!body || !validText(body.name,2,120)) return c.json({error:'SOURCE_NAME_REQUIRED'},400);
  if(typeof body.base_url!=='string' || body.base_url.length>500) return c.json({error:'SOURCE_BASE_URL_REQUIRED'},400);
  let baseUrl:URL;
  try {
    const normalizedBaseUrl=normalizeCredentialFreeHttpsUrl(body.base_url);
    if(!normalizedBaseUrl) return c.json({error:'SOURCE_BASE_URL_MUST_BE_HTTPS'},400);
    baseUrl=new URL(normalizedBaseUrl);
    if(!baseUrl.hostname.includes('.')) return c.json({error:'SOURCE_BASE_URL_MUST_BE_HTTPS'},400);
    baseUrl.pathname=baseUrl.pathname.replace(/\/+$/,'');
    baseUrl.search='';
    baseUrl.hash='';
  } catch { return c.json({error:'INVALID_SOURCE_BASE_URL'},400); }
  const sourceTypes=['official_website','directory','open_dataset','referral','manual_import','search_api'];
  const methods=['manual_research','documented_api','owner_provided','manual_import'];
  if(typeof body.source_type!=='string' || !sourceTypes.includes(body.source_type)) return c.json({error:'INVALID_SOURCE_TYPE'},400);
  if(typeof body.access_method!=='string' || !methods.includes(body.access_method)) return c.json({error:'INVALID_ACCESS_METHOD'},400);
  let termsUrl:string|null=null;
  if(body.terms_url!==undefined && body.terms_url!==null && body.terms_url!=='') {
    if(typeof body.terms_url!=='string' || body.terms_url.length>1000) return c.json({error:'INVALID_TERMS_URL'},400);
    const normalizedTermsUrl=normalizeCredentialFreeHttpsUrl(body.terms_url);
    if(!normalizedTermsUrl) return c.json({error:'TERMS_URL_MUST_BE_HTTPS'},400);
    termsUrl=normalizedTermsUrl;
  }
  if(body.access_method==='documented_api' && !termsUrl) return c.json({error:'DOCUMENTED_API_REQUIRES_TERMS_URL'},400);
  const rate=Number.isInteger(body.rate_limit_per_minute) ? Number(body.rate_limit_per_minute) : 1;
  const daily=Number.isInteger(body.daily_limit) ? Number(body.daily_limit) : 20;
  const scoutOverpassQuota=isScoutOverpassRegistryUrl(baseUrl.toString());
  const maximumRateLimit=scoutOverpassQuota?1:60;
  const maximumDailyLimit=scoutOverpassQuota?10:1000;
  if(rate<1 || rate>maximumRateLimit || daily<0 || daily>maximumDailyLimit) {
    return c.json({error:'INVALID_SOURCE_QUOTA'},400);
  }
  const id=crypto.randomUUID();
  let registryWrites;
  try {
    registryWrites = await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO source_registry(id,name,base_url,source_type,terms_url,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES(?,?,?,?,?,?,'under_review',0,?,?)",
      ).bind(id,body.name.trim(),baseUrl.toString(),body.source_type,termsUrl,body.access_method,rate,daily),
      c.env.DB.prepare(
        "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
      ).bind(crypto.randomUUID(),actor.id,'source_registry_created','source_registry',id,JSON.stringify({access_method:body.access_method})),
    ]);
  } catch {
    const duplicate = await c.env.DB.prepare('SELECT id FROM source_registry WHERE name=? OR base_url=? LIMIT 1')
      .bind(body.name.trim(),baseUrl.toString()).first();
    if (duplicate) return c.json({error:'SOURCE_ALREADY_REGISTERED'},409);
    return c.json({error:'SOURCE_CREATE_ATOMIC_WRITE_FAILED'},500);
  }
  if ((registryWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'SOURCE_CREATE_ATOMIC_WRITE_FAILED'},500);
  return c.json({id,status:'under_review',automation_allowed:false},201);
});

api.patch('/compliance/sources/:id', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const id=c.req.param('id');
  const current=await c.env.DB.prepare('SELECT * FROM source_registry WHERE id=?').bind(id).first<Record<string,unknown>>();
  if(!current) return c.json({error:'SOURCE_NOT_FOUND'},404);
  const body=await readJsonObject(c.req.raw);
  if(!body) return c.json({error:'INVALID_JSON'},400);

  const reviewChanged=['status','automation_allowed','review_notes'].some(key=>Object.prototype.hasOwnProperty.call(body,key));
  const status=body.status===undefined?String(current.status):String(body.status);
  if(!['under_review','approved','blocked'].includes(status)) return c.json({error:'INVALID_SOURCE_STATUS'},400);
  const automationAllowed=body.automation_allowed===undefined?Number(current.automation_allowed)===1:body.automation_allowed===true;
  const rateLimit=body.rate_limit_per_minute===undefined?Number(current.rate_limit_per_minute):Number(body.rate_limit_per_minute);
  const dailyLimit=body.daily_limit===undefined?Number(current.daily_limit):Number(body.daily_limit);
  const baseUrl=typeof current.base_url==='string'?current.base_url:null;
  const scoutOverpassQuota=isScoutOverpassRegistryUrl(baseUrl);
  const maximumRateLimit=scoutOverpassQuota?1:60;
  const maximumDailyLimit=scoutOverpassQuota?10:1000;
  if(!Number.isInteger(rateLimit)||rateLimit<1||rateLimit>maximumRateLimit||
     !Number.isInteger(dailyLimit)||dailyLimit<0||dailyLimit>maximumDailyLimit) {
    return c.json({error:'INVALID_SOURCE_QUOTA'},400);
  }

  const termsUrl=typeof current.terms_url==='string'?current.terms_url:null;
  const accessMethod=String(current.access_method) as 'manual_research'|'documented_api'|'owner_provided'|'manual_import';
  let notes=typeof current.review_notes==='string'?current.review_notes:null;
  if(reviewChanged) {
    const review=validateSourceApproval({
      status:status as 'under_review'|'approved'|'blocked',
      reviewNotes:body.review_notes===undefined?current.review_notes:body.review_notes,
      accessMethod,automationAllowed,baseUrl,termsUrl,
    });
    if(!review.ok) return c.json({error:review.error},400);
    notes=review.reviewNotes.slice(0,2000);
  }

  const action=reviewChanged?'source_registry_reviewed':'source_registry_quota_updated';
  // CURRENT_TIMESTAMP has one-second precision in SQLite. Compare the full mutable
  // snapshot as well as updated_at so two same-second Owner edits cannot overwrite each other.
  const reviewWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE source_registry SET status=?,automation_allowed=?,rate_limit_per_minute=?,daily_limit=?,adapter_enabled=CASE WHEN ?='approved' AND ?=1 AND ?>0 THEN adapter_enabled ELSE 0 END,approved_by_member_id=CASE WHEN ?=1 THEN ? ELSE approved_by_member_id END,reviewed_at=CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE reviewed_at END,review_notes=CASE WHEN ?=1 THEN ? ELSE review_notes END,updated_at=CURRENT_TIMESTAMP WHERE id=? AND updated_at IS ? AND status IS ? AND automation_allowed IS ? AND rate_limit_per_minute IS ? AND daily_limit IS ? AND adapter_id IS ? AND adapter_enabled IS ? AND approved_by_member_id IS ? AND reviewed_at IS ? AND review_notes IS ?",
    ).bind(
      status,automationAllowed?1:0,rateLimit,dailyLimit,status,automationAllowed?1:0,dailyLimit,
      reviewChanged?1:0,actor.id,reviewChanged?1:0,reviewChanged?1:0,notes,
      id,current.updated_at??null,current.status??null,current.automation_allowed??null,
      current.rate_limit_per_minute??null,current.daily_limit??null,current.adapter_id??null,
      current.adapter_enabled??null,current.approved_by_member_id??null,current.reviewed_at??null,
      current.review_notes??null,
    ),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,action,'source_registry',id,JSON.stringify({
      status,automation_allowed:automationAllowed,rate_limit_per_minute:rateLimit,daily_limit:dailyLimit,
      review_changed:reviewChanged,adapter_disabled_by_zero_quota:dailyLimit===0,
    })),
  ]);
  if ((reviewWrites[0]?.meta?.changes ?? 0) === 0) {
    if(reviewChanged) return c.json({error:'SOURCE_REVIEW_CONFLICT'},409);
    return c.json({error:'SOURCE_QUOTA_UPDATE_CONFLICT'},409);
  }
  return c.json({
    success:true,status,automation_allowed:automationAllowed,
    rate_limit_per_minute:rateLimit,daily_limit:dailyLimit,
    adapter_enabled:status==='approved'&&automationAllowed&&dailyLimit>0&&Number(current.adapter_enabled)===1,
  });
});

api.patch('/compliance/sources/:id/scout-adapter', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const id=c.req.param('id');
  const body=await readJsonObject(c.req.raw);
  if(!body || typeof body.enabled!=='boolean') return c.json({error:'INVALID_ADAPTER_STATE'},400);
  const current=await c.env.DB.prepare('SELECT * FROM source_registry WHERE id=?').bind(id)
    .first<Record<string,unknown>>();
  if(!current) return c.json({error:'SOURCE_NOT_FOUND'},404);

  const source={
    id:String(current.id),name:String(current.name),base_url:String(current.base_url),
    terms_url:typeof current.terms_url==='string'?current.terms_url:null,
    source_type:String(current.source_type),access_method:String(current.access_method),
    status:String(current.status),automation_allowed:Number(current.automation_allowed),
    adapter_id:SCOUT_OVERPASS_ADAPTER_ID,adapter_enabled:1,
    rate_limit_per_minute:Number(current.rate_limit_per_minute),daily_limit:Number(current.daily_limit),
    approved_by_member_id:typeof current.approved_by_member_id==='string'?current.approved_by_member_id:null,
    reviewed_at:typeof current.reviewed_at==='string'?current.reviewed_at:null,
    review_notes:typeof current.review_notes==='string'?current.review_notes:null,
  } satisfies ScoutOverpassSource;

  if(body.enabled && !isScoutOverpassSource(source)) {
    return c.json({
      error:'SCOUT_SOURCE_APPROVAL_REQUIRED',
      message:'Only the exact Private.coffee Overpass endpoint with Owner-approved documented API terms and automation may enable this adapter.',
    },409);
  }

  const adapterId=body.enabled?SCOUT_OVERPASS_ADAPTER_ID:(current.adapter_id||null);
  const enabled=body.enabled?1:0;
  // SQLite CURRENT_TIMESTAMP has one-second precision. Compare the full mutable
  // source snapshot too, so a concurrent quota/review write cannot leave a stale
  // adapter toggle enabled after its approval or quota assumptions have changed.
  const writes=await c.env.DB.batch([
    c.env.DB.prepare(
      'UPDATE source_registry SET adapter_id=?,adapter_enabled=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND updated_at IS ? AND status IS ? AND automation_allowed IS ? AND rate_limit_per_minute IS ? AND daily_limit IS ? AND adapter_id IS ? AND adapter_enabled IS ? AND approved_by_member_id IS ? AND reviewed_at IS ? AND review_notes IS ?',
    ).bind(
      adapterId,enabled,id,current.updated_at??null,current.status??null,
      current.automation_allowed??null,current.rate_limit_per_minute??null,
      current.daily_limit??null,current.adapter_id??null,current.adapter_enabled??null,
      current.approved_by_member_id??null,current.reviewed_at??null,current.review_notes??null,
    ),
    c.env.DB.prepare(
      "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'scout_adapter_toggled','source_registry',?,? WHERE changes()>0",
    ).bind(crypto.randomUUID(),actor.id,id,JSON.stringify({adapter_id:adapterId,enabled:body.enabled})),
  ]);
  if((writes[0]?.meta?.changes??0)===0) return c.json({error:'SCOUT_ADAPTER_UPDATE_CONFLICT'},409);
  return c.json({success:true,adapter_id:adapterId,adapter_enabled:body.enabled});
});

api.get('/agents/scout/candidates', async (c) => {
  if(!permits(c.get('member'),['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const rawLimit=Number(c.req.query('limit')||50);
  const limit=Number.isInteger(rawLimit)?Math.min(100,Math.max(1,rawLimit)):50;
  const result=await c.env.DB.prepare(
    'SELECT id,source_id,adapter_id,provider_id,provider_type,name,amenity,cuisine,street,suburb,postcode,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status,imported_business_id FROM scout_candidates ORDER BY last_seen_at DESC,id ASC LIMIT ?',
  ).bind(limit).all();
  return c.json({
    candidates:result.results||[],
    notes:['All SCOUT results remain unverified until Owner review.','OSM data attribution is required: © OpenStreetMap contributors; Open Database License (ODbL).'],
  });
});

api.get('/agents/scout/runs', async (c) => {
  if(!permits(c.get('member'),['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const result=await c.env.DB.prepare(
    'SELECT id,source_id,adapter_id,requested_at,finished_at,status,http_status,response_bytes,candidate_count,rejected_count,error_code FROM scout_adapter_runs ORDER BY requested_at DESC LIMIT 20',
  ).all();
  return c.json({runs:result.results||[]});
});

api.post('/agents/scout/sources/:id/run', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const globalPause=await settingValue(c.env.DB,'agents_globally_paused');
  if(globalPause!==false) return c.json({error:'SCHEDULER_GLOBALLY_PAUSED'},409);

  const agent=await c.env.DB.prepare(
    "SELECT id,enabled,status FROM agents WHERE role='lead_discovery' LIMIT 1",
  ).first<{id:string;enabled:number;status:string}>();
  if(!agent || agent.enabled!==1 || agent.status!=='dry_run') {
    return c.json({error:'SCOUT_AGENT_NOT_ENABLED',message:'The Owner must separately enable the lead-discovery role in assisted/dry-run mode.'},409);
  }

  const sourceRow=await c.env.DB.prepare(
    'SELECT id,name,base_url,terms_url,source_type,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes FROM source_registry WHERE id=?',
  ).bind(c.req.param('id')).first<ScoutOverpassSource>();
  if(!sourceRow || !isScoutOverpassSource(sourceRow)) {
    return c.json({error:'SCOUT_SOURCE_NOT_READY',message:'The source must be Owner-approved, automation-enabled and explicitly adapter-enabled.'},409);
  }

  const now=new Date();
  const nowIso=now.toISOString();
  const minuteAgo=new Date(now.getTime()-60_000).toISOString();
  const usageDate=karachiDateOnly(now);
  const dailyLimit=Math.min(10,sourceRow.daily_limit);
  const existingUsage=await c.env.DB.prepare(
    'SELECT request_count,last_requested_at FROM scout_source_daily_usage WHERE source_id=? AND usage_date=?',
  ).bind(sourceRow.id,usageDate).first<{request_count:number;last_requested_at:string|null}>();
  if((existingUsage?.request_count||0)>=dailyLimit) return c.json({error:'SCOUT_DAILY_QUOTA_EXHAUSTED'},429);
  if(existingUsage?.last_requested_at && existingUsage.last_requested_at>minuteAgo) {
    return c.json({error:'SCOUT_MINUTE_QUOTA_EXHAUSTED',retry_after_seconds:60},429);
  }

  const runId=crypto.randomUUID();
  let started;
  try {
    started=await c.env.DB.batch([
      c.env.DB.prepare(
        SCOUT_QUOTA_RESERVATION_SQL,
      ).bind(sourceRow.id,usageDate,nowIso,sourceRow.id,minuteAgo),
      c.env.DB.prepare(
        "INSERT INTO scout_adapter_runs(id,source_id,adapter_id,started_by_member_id,requested_at,status) SELECT ?,?,?,?,?, 'running' WHERE changes()>0",
      ).bind(runId,sourceRow.id,SCOUT_OVERPASS_ADAPTER_ID,actor.id,nowIso),
      c.env.DB.prepare(
        "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'scout_adapter_run_started','scout_adapter_run',?,? WHERE changes()>0",
      ).bind(crypto.randomUUID(),actor.id,runId,JSON.stringify({source_id:sourceRow.id,adapter_id:SCOUT_OVERPASS_ADAPTER_ID})),
    ]);
  } catch {
    return c.json({error:'SCOUT_QUOTA_RESERVATION_CONFLICT'},429);
  }
  if((started[0]?.meta?.changes??0)===0) {
    const latest=await c.env.DB.prepare(
      'SELECT request_count,last_requested_at FROM scout_source_daily_usage WHERE source_id=? AND usage_date=?',
    ).bind(sourceRow.id,usageDate).first<{request_count:number;last_requested_at:string|null}>();
    if((latest?.request_count||0)>=dailyLimit) return c.json({error:'SCOUT_DAILY_QUOTA_EXHAUSTED'},429);
    return c.json({error:'SCOUT_MINUTE_QUOTA_EXHAUSTED',retry_after_seconds:60},429);
  }
  if((started[1]?.meta?.changes??0)===0) return c.json({error:'SCOUT_RUN_AUDIT_WRITE_FAILED'},500);

  let failureStage:'provider_fetch'|'result_commit'='provider_fetch';
  try {
    // Recheck all activation gates immediately before the sole fixed-origin request.
    const [pauseNow,sourceNow,agentNow]=await Promise.all([
      settingValue(c.env.DB,'agents_globally_paused'),
      c.env.DB.prepare(
        'SELECT id,name,base_url,terms_url,source_type,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes FROM source_registry WHERE id=?',
      ).bind(sourceRow.id).first<ScoutOverpassSource>(),
      c.env.DB.prepare(
        "SELECT id,enabled,status FROM agents WHERE role='lead_discovery' LIMIT 1",
      ).first<{id:string;enabled:number;status:string}>(),
    ]);
    const gateError=pauseNow!==false?'GLOBAL_PAUSE'
      :(!sourceNow||!isScoutOverpassSource(sourceNow))?'SOURCE_DISABLED'
      :(!agentNow||agentNow.enabled!==1||agentNow.status!=='dry_run')?'SCOUT_AGENT_DISABLED'
      :null;
    if(gateError) {
      await c.env.DB.batch([
        c.env.DB.prepare(
          "UPDATE scout_adapter_runs SET status='cancelled',finished_at=?,error_code=? WHERE id=? AND status='running'",
        ).bind(new Date().toISOString(),gateError,runId),
        c.env.DB.prepare(
          "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) VALUES(?,?,'scout_adapter_run_cancelled','scout_adapter_run',?,?)",
        ).bind(crypto.randomUUID(),actor.id,runId,JSON.stringify({source_id:sourceRow.id,error_code:gateError,request_count:0})),
      ]);
      return c.json({error:gateError},409);
    }

    const fetched=await fetchScoutOverpassCandidates(fetch);
    const finishedAt=new Date().toISOString();
    const statements:D1PreparedStatement[]=[];
    for(const candidate of fetched.candidates) {
      statements.push(c.env.DB.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,cuisine,street,suburb,postcode,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'unverified') ON CONFLICT(source_id,provider_id) DO UPDATE SET last_seen_at=excluded.last_seen_at,updated_at=CURRENT_TIMESTAMP",
      ).bind(
        crypto.randomUUID(),sourceRow.id,SCOUT_OVERPASS_ADAPTER_ID,candidate.provider_id,candidate.provider_type,
        candidate.name,candidate.amenity,candidate.cuisine,candidate.street,candidate.suburb,candidate.postcode,
        candidate.website_url,candidate.latitude,candidate.longitude,candidate.source_url,
        SCOUT_OSM_ATTRIBUTION_URL,finishedAt,finishedAt,
      ));
    }
    statements.push(c.env.DB.prepare(
      "UPDATE scout_adapter_runs SET status='succeeded',finished_at=?,http_status=200,response_bytes=?,candidate_count=?,rejected_count=? WHERE id=? AND status='running'",
    ).bind(finishedAt,fetched.response_bytes,fetched.candidates.length,fetched.rejected_count,runId));
    statements.push(c.env.DB.prepare(
      "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) VALUES(?,?,'scout_adapter_run_succeeded','scout_adapter_run',?,?)",
    ).bind(crypto.randomUUID(),actor.id,runId,JSON.stringify({
      source_id:sourceRow.id,candidate_count:fetched.candidates.length,rejected_count:fetched.rejected_count,
      response_bytes:fetched.response_bytes,request_count:1,crm_businesses_created:0,contacts_created:0,
      contact_permissions_created:0,outbound_messages:0,
    })));
    // Candidates, run success state and success audit are one atomic D1 commit.
    // A failure here must be reported as a result-commit failure, not only a candidate insert failure.
    failureStage='result_commit';
    await c.env.DB.batch(statements);
    return c.json({
      run_id:runId,status:'succeeded',candidate_count:fetched.candidates.length,
      rejected_count:fetched.rejected_count,candidates:fetched.candidates,
      attribution:'© OpenStreetMap contributors — Open Database License (ODbL)',
      attribution_url:SCOUT_OSM_ATTRIBUTION_URL,
      message:'Unverified research candidates stored separately. No CRM business, contact, permission, task or outbound message was created.',
    },201);
  } catch(error) {
    const known=['SCOUT_PROVIDER_RATE_LIMITED','SCOUT_PROVIDER_HTTP_ERROR','SCOUT_PROVIDER_CONTENT_TYPE_INVALID',
      'SCOUT_PROVIDER_RESPONSE_TOO_LARGE','SCOUT_PROVIDER_JSON_INVALID','SCOUT_PROVIDER_SCHEMA_INVALID',
      'SCOUT_PROVIDER_RESULT_LIMIT_EXCEEDED','SCOUT_PROVIDER_BODY_MISSING','SCOUT_PROVIDER_READ_FAILED'];
    const providerError=error instanceof Error && known.includes(error.message)?error.message:null;
    const errorCode=failureStage==='result_commit'?'SCOUT_RESULT_COMMIT_FAILED'
      :providerError||'SCOUT_PROVIDER_UNAVAILABLE';
    await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE scout_adapter_runs SET status='failed',finished_at=?,error_code=? WHERE id=? AND status='running'",
      ).bind(new Date().toISOString(),errorCode,runId),
      c.env.DB.prepare(
        "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) VALUES(?,?,'scout_adapter_run_failed','scout_adapter_run',?,?)",
      ).bind(crypto.randomUUID(),actor.id,runId,JSON.stringify({source_id:sourceRow.id,error_code:errorCode,request_count:1,failure_stage:failureStage})),
    ]);
    return c.json({error:errorCode,run_id:runId,failure_stage:failureStage},502);
  }
});



api.post('/agents/scout/candidates/:id/review', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const body=await readJsonObject(c.req.raw);
  if(!body) return c.json({error:'INVALID_JSON'},400);
  const reviewStatus=body.review_status;
  if(reviewStatus!=='verified' && reviewStatus!=='rejected') {
    return c.json({error:'INVALID_SCOUT_REVIEW_STATUS'},400);
  }
  const reviewNote=typeof body.review_note==='string'?body.review_note.trim():'';
  if(reviewNote.length<12 || reviewNote.length>500) {
    return c.json({error:'SCOUT_REVIEW_NOTE_REQUIRED'},400);
  }

  let verificationUrl:string|null=null;
  if(reviewStatus==='verified') {
    if(typeof body.verification_url!=='string' || body.verification_url.length>1000) {
      return c.json({error:'SCOUT_INDEPENDENT_EVIDENCE_REQUIRED'},400);
    }
    verificationUrl=normalizeIndependentScoutEvidenceUrl(body.verification_url);
    if(!verificationUrl) return c.json({error:'SCOUT_EVIDENCE_MUST_BE_INDEPENDENT',message:'Use a public, credential-free HTTPS business source independent of the provider.'},400);
  }

  const candidate=await c.env.DB.prepare(
    'SELECT id,source_id,provider_id,review_status,imported_business_id FROM scout_candidates WHERE id=?',
  ).bind(c.req.param('id')).first<{
    id:string;source_id:string;provider_id:string;review_status:string;imported_business_id:string|null;
  }>();
  if(!candidate) return c.json({error:'SCOUT_CANDIDATE_NOT_FOUND'},404);
  if(candidate.imported_business_id) return c.json({error:'SCOUT_CANDIDATE_ALREADY_IMPORTED'},409);
  if(candidate.review_status!=='unverified') return c.json({error:'SCOUT_CANDIDATE_ALREADY_REVIEWED'},409);

  const reviewedAt=new Date().toISOString();
  let writes;
  try {
    writes=await c.env.DB.batch([
      c.env.DB.prepare(
        "UPDATE scout_candidates SET review_status=?,reviewed_by_member_id=?,reviewed_at=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND review_status='unverified' AND imported_business_id IS NULL",
      ).bind(reviewStatus,actor.id,reviewedAt,candidate.id),
      c.env.DB.prepare(
        "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'scout_candidate_reviewed','scout_candidate',?,? WHERE changes()>0",
      ).bind(crypto.randomUUID(),actor.id,candidate.id,JSON.stringify({
        source_id:candidate.source_id,provider_id:candidate.provider_id,review_status:reviewStatus,
        review_note:reviewNote,verification_url:verificationUrl,
      })),
    ]);
  } catch {
    // D1 batch keeps the candidate update and audit insert atomic.
    return c.json({error:'SCOUT_CANDIDATE_REVIEW_WRITE_FAILED'},500);
  }
  if((writes[0]?.meta?.changes??0)===0) return c.json({error:'SCOUT_CANDIDATE_REVIEW_CONFLICT'},409);
  return c.json({
    success:true,candidate_id:candidate.id,review_status:reviewStatus,
    note:reviewStatus==='verified'
      ? 'Owner review recorded against an independent HTTPS business source. Contact permission remains unknown.'
      : 'Candidate rejected and retained for audit. No CRM or contact records were created.',
  });
});

api.post('/agents/scout/candidates/:id/import', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const candidate=await c.env.DB.prepare(
    'SELECT id,source_id,provider_id,name,amenity,suburb,website_url,source_url,review_status,reviewed_by_member_id,reviewed_at,imported_business_id FROM scout_candidates WHERE id=?',
  ).bind(c.req.param('id')).first<{
    id:string;source_id:string;provider_id:string;name:string;amenity:'restaurant'|'cafe';
    suburb:string|null;website_url:string|null;source_url:string;review_status:string;
    reviewed_by_member_id:string|null;reviewed_at:string|null;imported_business_id:string|null;
  }>();
  if(!candidate) return c.json({error:'SCOUT_CANDIDATE_NOT_FOUND'},404);
  if(candidate.imported_business_id) {
    return c.json({error:'SCOUT_CANDIDATE_ALREADY_IMPORTED',business_id:candidate.imported_business_id},409);
  }
  if(candidate.review_status!=='verified' || !candidate.reviewed_by_member_id || !candidate.reviewed_at) {
    return c.json({error:'SCOUT_CANDIDATE_OWNER_REVIEW_REQUIRED'},409);
  }

  const review=await c.env.DB.prepare(
    "SELECT metadata_json FROM audit_log WHERE action='scout_candidate_reviewed' AND entity_type='scout_candidate' AND entity_id=? ORDER BY created_at DESC,id DESC LIMIT 1",
  ).bind(candidate.id).first<{metadata_json:string}>();
  let reviewEvidence:{verification_url?:unknown;review_note?:unknown;review_status?:unknown}|null=null;
  try { reviewEvidence=review?JSON.parse(review.metadata_json) as {verification_url?:unknown;review_note?:unknown;review_status?:unknown}:null; }
  catch { reviewEvidence=null; }
  const verificationUrl=typeof reviewEvidence?.verification_url==='string'
    ? normalizeIndependentScoutEvidenceUrl(reviewEvidence.verification_url)
    : null;
  if(!reviewEvidence || reviewEvidence.review_status!=='verified' || !verificationUrl ||
    typeof reviewEvidence.review_note!=='string' || reviewEvidence.review_note.trim().length<12) {
    return c.json({error:'SCOUT_INDEPENDENT_REVIEW_EVIDENCE_MISSING'},409);
  }
  if(!verificationUrl || !candidate.name.trim() || candidate.name.trim().length>120) {
    return c.json({error:'SCOUT_CANDIDATE_DATA_INVALID'},409);
  }
  const website=parseWebsite(candidate.website_url);
  if(!website) return c.json({error:'SCOUT_CANDIDATE_WEBSITE_INVALID'},409);
  const city='Karachi';
  const normalizedName=candidate.name.trim().toLowerCase();
  const duplicate=await c.env.DB.prepare(
    "SELECT id,name FROM businesses WHERE (? IS NOT NULL AND domain=?) OR (normalized_name=? AND COALESCE(city,'')=? AND country_code='PK') LIMIT 1",
  ).bind(website.domain,website.domain,normalizedName,city).first<{id:string;name:string}>();
  if(duplicate) return c.json({
    error:'SCOUT_IMPORT_DUPLICATE_REVIEW_REQUIRED',
    existing_business_id:duplicate.id,
    message:'A matching CRM business already exists. Review that record manually instead of creating a duplicate.',
  },409);

  const businessId=crypto.randomUUID();
  const sourceId=crypto.randomUUID();
  const eventId=crypto.randomUUID();
  const auditId=crypto.randomUUID();
  const industry=candidate.amenity==='restaurant'?'Restaurant':'Cafe';
  const eventPayload=JSON.stringify({
    source:'scout_openstreetmap_candidate',candidate_id:candidate.id,source_id:candidate.source_id,
    provider_id:candidate.provider_id,osm_source_url:candidate.source_url,
    independent_verification_url:verificationUrl,locality:candidate.suburb,
    attribution:'© OpenStreetMap contributors — Open Database License (ODbL)',
    contact_permission:'unknown',crm_imported_by_owner:true,
  });
  let writes;
  try {
    writes=await c.env.DB.batch([
      c.env.DB.prepare(
        "INSERT INTO businesses(id,name,normalized_name,domain,website_url,industry,city,country_code,pipeline_stage,priority) SELECT ?,?,?,?,?,?,?,'PK','new','low' WHERE EXISTS (SELECT 1 FROM scout_candidates WHERE id=? AND review_status='verified' AND imported_business_id IS NULL) AND NOT EXISTS (SELECT 1 FROM businesses WHERE (? IS NOT NULL AND domain=?) OR (normalized_name=? AND COALESCE(city,'')=? AND country_code='PK'))",
      ).bind(
        businessId,candidate.name.trim(),normalizedName,website.domain,website.url,industry,city,
        candidate.id,website.domain,website.domain,normalizedName,city,
      ),
      c.env.DB.prepare(
        'UPDATE scout_candidates SET imported_business_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND review_status=? AND imported_business_id IS NULL AND EXISTS (SELECT 1 FROM businesses WHERE id=?)',
      ).bind(businessId,candidate.id,'verified',businessId),
      c.env.DB.prepare(
        "INSERT INTO sources(id,business_id,source_url,source_name,collection_method,evidence_summary,status) SELECT ?,?,?,?,?,?,'verified' WHERE EXISTS (SELECT 1 FROM scout_candidates WHERE id=? AND imported_business_id=?)",
      ).bind(
        sourceId,businessId,verificationUrl,'Owner-reviewed independent business source',
        'scout_candidate_owner_review',String(reviewEvidence.review_note).trim().slice(0,500),
        candidate.id,businessId,
      ),
      c.env.DB.prepare(
        "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'scout_candidate_imported',? WHERE EXISTS (SELECT 1 FROM scout_candidates WHERE id=? AND imported_business_id=?)",
      ).bind(eventId,businessId,actor.id,eventPayload,candidate.id,businessId),
      c.env.DB.prepare(
        "INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'scout_candidate_imported','business',?,? WHERE EXISTS (SELECT 1 FROM scout_candidates WHERE id=? AND imported_business_id=?)",
      ).bind(auditId,actor.id,businessId,JSON.stringify({
        candidate_id:candidate.id,source_id:candidate.source_id,provider_id:candidate.provider_id,
        independent_verification_url:verificationUrl,contacts_created:0,contact_permissions_created:0,
        proposals_created:0,outbound_messages:0,
      }),candidate.id,businessId),
    ]);
  } catch {
    return c.json({error:'SCOUT_CANDIDATE_IMPORT_WRITE_FAILED'},500);
  }
  if((writes[0]?.meta?.changes??0)===0 || (writes[1]?.meta?.changes??0)===0) {
    return c.json({error:'SCOUT_CANDIDATE_IMPORT_CONFLICT'},409);
  }
  return c.json({
    success:true,business_id:businessId,
    business:{name:candidate.name,industry,city,website_url:website.url},
    note:'Owner-reviewed business added to CRM. No contact, contact permission, score, task, proposal or outbound message was created.',
  },201);
});

api.get('/proposals', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const result = await c.env.DB.prepare(
    'SELECT p.id,p.business_id,b.name AS business_name,p.status,p.currency,p.total_minor,p.scope_json,p.proposal_title,p.valid_until,p.delivery_days_min,p.delivery_days_max,p.payment_terms,p.tax_treatment_note,p.tax_evidence_ref,p.assumptions_json,p.exclusions_json,p.customer_request_evidence,p.internal_only,p.approval_note,p.approved_at,sp.name AS package_name FROM proposals p JOIN businesses b ON b.id=p.business_id LEFT JOIN service_packages sp ON sp.id=p.service_package_id ORDER BY p.rowid DESC LIMIT 200',
  ).all();
  return c.json({ proposals:result.results || [] });
});

api.get('/proposals/readiness', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({ error: 'FORBIDDEN' }, 403);
  const [requests,packages] = await Promise.all([
    c.env.DB.prepare(
      "SELECT d.id AS discovery_record_id,d.business_id,b.name AS business_name,d.interaction_date,d.confirmed_need,d.requested_scope,d.proposal_request_evidence,d.timeline,d.budget_context FROM discovery_records d JOIN businesses b ON b.id=d.business_id WHERE d.proposal_requested=1 AND d.decision_maker_status='confirmed' AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.discovery_record_id=d.id AND p.status NOT IN ('declined','expired','withdrawn')) ORDER BY d.interaction_date DESC LIMIT 100",
    ).all(),
    c.env.DB.prepare(
      "SELECT p.id AS service_package_id,p.service_id,p.name,p.description,p.scope_json,p.price_minor,p.currency,p.delivery_days_min,p.delivery_days_max,s.name AS service_name FROM service_packages p JOIN services s ON s.id=p.service_id WHERE p.status='active' AND s.status='active' AND p.price_minor>0 ORDER BY s.name,p.name",
    ).all(),
  ]);
  return c.json({ proposal_requests:requests.results || [], active_packages:packages.results || [] });
});

api.post('/proposals', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error:'OWNER_REQUIRED' },403);
  const agencyIdentity = await c.env.DB.prepare('SELECT identity_verified,legal_name FROM agency_profile WHERE id=1').first<{identity_verified:number;legal_name:string|null}>();
  if (agencyIdentity?.identity_verified !== 1 || !agencyIdentity.legal_name?.trim()) {
    return c.json({ error:'AGENCY_IDENTITY_OWNER_ATTESTATION_REQUIRED',message:'Record an evidence-backed Owner identity attestation before preparing proposal drafts.' },409);
  }
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error:'INVALID_JSON' },400);
  const input = validateProposalInput(body);
  if (!input) return c.json({ error:'INVALID_PROPOSAL_DRAFT',message:'Check the customer request, active package, title, scope, exclusions, payment terms and tax note.' },400);

  if (input.valid_until && input.valid_until < karachiDateOnly()) {
    return c.json({error:'PROPOSAL_EXPIRY_IN_PAST',message:'Choose today or a future expiry date, or leave the expiry blank.'},400);
  }

  const discovery = await c.env.DB.prepare(
    "SELECT id,business_id,decision_maker_status,proposal_requested,proposal_request_evidence,confirmed_need FROM discovery_records WHERE id=?",
  ).bind(input.discovery_record_id).first<{
    id:string;business_id:string;decision_maker_status:string;proposal_requested:number;
    proposal_request_evidence:string;confirmed_need:string;
  }>();
  if (!discovery || discovery.proposal_requested !== 1 ||
      discovery.decision_maker_status !== 'confirmed' ||
      discovery.proposal_request_evidence.trim().length < 8) {
    return c.json({ error:'CUSTOMER_PROPOSAL_REQUEST_REQUIRED',message:'A confirmed decision-maker must explicitly request a proposal in a saved discovery record.' },409);
  }

  const packageRecord = await c.env.DB.prepare(
    "SELECT p.id,p.name,p.price_minor,p.currency,p.scope_json,p.delivery_days_min,p.delivery_days_max,s.status AS service_status FROM service_packages p JOIN services s ON s.id=p.service_id WHERE p.id=? AND p.status='active'",
  ).bind(input.service_package_id).first<{
    id:string;name:string;price_minor:number;currency:string;scope_json:string;
    delivery_days_min:number|null;delivery_days_max:number|null;service_status:string;
  }>();
  if (!packageRecord || packageRecord.service_status !== 'active' || !Number.isSafeInteger(packageRecord.price_minor) || packageRecord.price_minor <= 0 || !['PKR','USD'].includes(packageRecord.currency)) {
    return c.json({ error:'ACTIVE_APPROVED_PACKAGE_REQUIRED',message:'Only a published package linked to an active service can be quoted.' },409);
  }

  const duplicate = await c.env.DB.prepare(
    "SELECT id FROM proposals WHERE discovery_record_id=? AND status NOT IN ('declined','expired','withdrawn') LIMIT 1",
  ).bind(discovery.id).first();
  if (duplicate) return c.json({ error:'PROPOSAL_ALREADY_EXISTS_FOR_DISCOVERY' },409);

  const scopeSnapshot = {
    scope:input.scope_items,
    exclusions:input.exclusions,
    assumptions:input.assumptions,
    package_name:packageRecord.name,
  };
  const id = crypto.randomUUID();
  const createWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO proposals(id,business_id,status,currency,total_minor,scope_json,discovery_record_id,service_package_id,proposal_title,valid_until,delivery_days_min,delivery_days_max,payment_terms,tax_treatment_note,assumptions_json,exclusions_json,created_by_member_id,customer_request_evidence,internal_only) SELECT ?,d.business_id,'draft',sp.currency,sp.price_minor,?,d.id,sp.id,?,?,sp.delivery_days_min,sp.delivery_days_max,?,?,?,?,?,d.proposal_request_evidence,1 FROM discovery_records d JOIN service_packages sp ON sp.id=? AND sp.status='active' JOIN services s ON s.id=sp.service_id AND s.status='active' WHERE d.id=? AND d.proposal_requested=1 AND d.decision_maker_status='confirmed' AND length(trim(d.proposal_request_evidence))>=8 AND sp.price_minor>0 AND sp.currency IN ('PKR','USD') AND sp.price_minor=? AND sp.currency=? AND EXISTS (SELECT 1 FROM agency_profile WHERE id=1 AND identity_verified=1) AND NOT EXISTS (SELECT 1 FROM proposals existing WHERE existing.discovery_record_id=d.id AND existing.status NOT IN ('declined','expired','withdrawn'))",
    ).bind(
      id,JSON.stringify(scopeSnapshot),input.proposal_title,input.valid_until || null,
      input.payment_terms,input.tax_treatment_note,JSON.stringify(input.assumptions),
      JSON.stringify(input.exclusions),actor.id,packageRecord.id,discovery.id,packageRecord.price_minor,packageRecord.currency,
    ),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'proposal_draft_created',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),discovery.business_id,actor.id,JSON.stringify({proposal_id:id,discovery_record_id:discovery.id,package_id:packageRecord.id})),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'proposal_draft_created','proposal',id,JSON.stringify({business_id:discovery.business_id,discovery_record_id:discovery.id,package_id:packageRecord.id})),
  ]);
  if ((createWrites[0]?.meta?.changes ?? 0) === 0) {
    return c.json({
      error:'PROPOSAL_NOT_CREATED',
      message:'The discovery request or active package changed, expired, or already has a proposal. Refresh readiness before retrying.',
    },409);
  }
  return c.json({id,status:'draft',internal_only:true,message_sent:false,customer_notified:false},201);
});

api.post('/proposals/:id/approve', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error:'OWNER_REQUIRED' },403);
  const agencyIdentity = await c.env.DB.prepare('SELECT identity_verified,legal_name FROM agency_profile WHERE id=1').first<{identity_verified:number;legal_name:string|null}>();
  if (agencyIdentity?.identity_verified !== 1 || !agencyIdentity.legal_name?.trim()) {
    return c.json({ error:'AGENCY_IDENTITY_OWNER_ATTESTATION_REQUIRED',message:'Record an evidence-backed Owner identity attestation before approving proposals.' },409);
  }
  const id = c.req.param('id');
  const proposal = await c.env.DB.prepare(
    "SELECT p.id,p.business_id,p.status,p.service_package_id,p.discovery_record_id,p.valid_until,p.tax_treatment_note,p.tax_evidence_ref,d.proposal_requested,d.decision_maker_status,sp.status AS package_status,s.status AS service_status FROM proposals p LEFT JOIN discovery_records d ON d.id=p.discovery_record_id LEFT JOIN service_packages sp ON sp.id=p.service_package_id LEFT JOIN services s ON s.id=sp.service_id WHERE p.id=?",
  ).bind(id).first<{
    id:string;business_id:string;status:string;service_package_id:string|null;discovery_record_id:string|null;
    valid_until:string|null;tax_treatment_note:string;tax_evidence_ref:string;proposal_requested:number|null;
    decision_maker_status:string|null;package_status:string|null;service_status:string|null;
  }>();
  if (!proposal) return c.json({error:'PROPOSAL_NOT_FOUND'},404);
  if (proposal.status !== 'draft') return c.json({error:'PROPOSAL_NOT_DRAFT'},409);
  if (proposal.proposal_requested !== 1 || proposal.decision_maker_status !== 'confirmed' ||
      proposal.package_status !== 'active' || proposal.service_status !== 'active') {
    return c.json({error:'PROPOSAL_APPROVAL_GATES_NOT_MET'},409);
  }
  if (proposal.valid_until && proposal.valid_until < karachiDateOnly()) {
    return c.json({error:'PROPOSAL_EXPIRED'},409);
  }
  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({error:'INVALID_JSON'},400);
  const taxReview = validateProposalTaxReview(body);
  if (!taxReview) return c.json({
    error:'TAX_EVIDENCE_REVIEW_REQUIRED',
    message:'Internal approval requires a confirmed tax-treatment note, an HTTPS reference to the supporting SRB or qualified-adviser evidence, and explicit owner attestation that the source was opened and checked against this exact scope and supply period. The app does not determine tax classification or rates.',
  },409);
  const approvalNote = validateProposalApprovalNote(body.approval_note);
  if (!approvalNote) return c.json({error:'OWNER_APPROVAL_NOTE_REQUIRED'},400);

  const approvalWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE proposals SET status='approved',tax_treatment_note=?,tax_evidence_ref=?,approved_by_member_id=?,approved_at=CURRENT_TIMESTAMP,approval_note=? WHERE id=? AND status='draft' AND (valid_until IS NULL OR valid_until>=date('now','+5 hours')) AND EXISTS (SELECT 1 FROM discovery_records d WHERE d.id=proposals.discovery_record_id AND d.business_id=proposals.business_id AND d.proposal_requested=1 AND d.decision_maker_status='confirmed' AND length(trim(d.proposal_request_evidence))>=8) AND EXISTS (SELECT 1 FROM service_packages sp JOIN services s ON s.id=sp.service_id WHERE sp.id=proposals.service_package_id AND sp.status='active' AND s.status='active') AND EXISTS (SELECT 1 FROM agency_profile WHERE id=1 AND identity_verified=1)",
    ).bind(taxReview.tax_treatment_note,taxReview.tax_evidence_ref,actor.id,approvalNote,id),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'proposal_approved_internally',? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),proposal.business_id,actor.id,JSON.stringify({proposal_id:id,internal_only:true,tax_evidence_ref:taxReview.tax_evidence_ref})),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'proposal_approved_internally','proposal',id,JSON.stringify({
      business_id:proposal.business_id,
      tax_evidence_ref:taxReview.tax_evidence_ref,
      tax_evidence_reviewed:true,
    })),
  ]);
  if ((approvalWrites[0]?.meta?.changes ?? 0) === 0) {
    return c.json({error:'PROPOSAL_APPROVAL_RACE',message:'This proposal is no longer a draft. Refresh it before trying again.'},409);
  }
  return c.json({success:true,status:'approved',internal_only:true,message_sent:false,customer_notified:false});
});

api.get('/crm/businesses/:id/deals', async (c) => {
  if (c.get('member').role !== 'owner') return c.json({ error: 'OWNER_REQUIRED' }, 403);
  const businessId=c.req.param('id');
  const business=await c.env.DB.prepare('SELECT id FROM businesses WHERE id=?').bind(businessId).first();
  if(!business) return c.json({error:'BUSINESS_NOT_FOUND'},404);
  const result=await c.env.DB.prepare(
    'SELECT id,business_id,proposal_id,status,value_minor,currency,paid_at,customer_acceptance_ref,payment_evidence_ref,verification_status,verified_by_member_id,verified_at,created_at FROM deals WHERE business_id=? ORDER BY created_at DESC',
  ).bind(businessId).all();
  return c.json({deals:result.results||[]});
});


api.post('/crm/businesses/:id/deals', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error:'OWNER_REQUIRED' },403);
  const businessId = c.req.param('id');
  const business = await c.env.DB.prepare('SELECT id,pipeline_stage FROM businesses WHERE id=?').bind(businessId).first<{id:string;pipeline_stage:string}>();
  if (!business) return c.json({ error:'BUSINESS_NOT_FOUND' },404);
  if (business.pipeline_stage === 'won') return c.json({ error:'BUSINESS_ALREADY_WON' },409);

  const body = await readJsonObject(c.req.raw);
  if (!body) return c.json({ error:'INVALID_JSON' },400);
  if (!hasOwnerVerifiedSaleAttestation(body,'owner_confirmed_written_acceptance')) return c.json({
    error:'OWNER_WRITTEN_ACCEPTANCE_ATTESTATION_REQUIRED',
    message:'The owner must confirm that the customer explicitly accepted the exact written scope and terms for this approved proposal.',
  },400);
  if (!validText(body.customer_acceptance_ref,8,500)) return c.json({ error:'CUSTOMER_ACCEPTANCE_REFERENCE_REQUIRED' },400);
  if (typeof body.proposal_id !== 'string' || !validText(body.proposal_id,8,100)) return c.json({ error:'APPROVED_PROPOSAL_REQUIRED' },400);

  const proposal = await c.env.DB.prepare(
    'SELECT id,status,total_minor,currency,valid_until FROM proposals WHERE id=? AND business_id=?',
  ).bind(body.proposal_id,businessId).first<{id:string;status:string;total_minor:number;currency:string;valid_until:string|null}>();
  if (!proposal) return c.json({ error:'PROPOSAL_NOT_FOUND' },404);
  if (proposal.status !== 'approved') return c.json({ error:'PROPOSAL_NOT_OWNER_APPROVED' },409);
  if (proposal.valid_until && proposal.valid_until < karachiDateOnly()) return c.json({ error:'PROPOSAL_EXPIRED' },409);
  if (!Number.isSafeInteger(proposal.total_minor) || proposal.total_minor <= 0 || !['PKR','USD'].includes(proposal.currency)) {
    return c.json({ error:'APPROVED_PROPOSAL_VALUE_INVALID' },409);
  }

  const id = crypto.randomUUID();
  const acceptanceMetadata = {
    deal_id:id,
    proposal_id:proposal.id,
    value_minor:proposal.total_minor,
    currency:proposal.currency,
    owner_confirmed_written_acceptance:true,
  };
  // The insert re-checks approval/expiry and duplicate state in the transaction.
  // The deal value and currency are read from the approved proposal, never the client request.
  const acceptanceWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO deals(id,business_id,proposal_id,status,value_minor,currency,customer_acceptance_ref,verification_status,created_at) SELECT ?,p.business_id,p.id,'pending_payment',p.total_minor,p.currency,?,'unverified',CURRENT_TIMESTAMP FROM proposals p JOIN businesses b ON b.id=p.business_id WHERE p.id=? AND p.business_id=? AND p.status='approved' AND p.total_minor=? AND p.currency=? AND (p.valid_until IS NULL OR p.valid_until >= date('now','+5 hours')) AND b.pipeline_stage NOT IN ('won','lost','suppressed') AND NOT EXISTS (SELECT 1 FROM deals d WHERE d.proposal_id=p.id)",
    ).bind(id,body.customer_acceptance_ref.trim(),proposal.id,businessId,proposal.total_minor,proposal.currency),
    c.env.DB.prepare(
      "UPDATE businesses SET pipeline_stage='proposal',updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()>0",
    ).bind(businessId),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'customer_acceptance_recorded',? WHERE changes()>0",
    ).bind(crypto.randomUUID(),businessId,actor.id,JSON.stringify(acceptanceMetadata)),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()>0",
    ).bind(crypto.randomUUID(),actor.id,'deal_acceptance_recorded','deal',id,JSON.stringify({
      business_id:businessId,
      proposal_id:proposal.id,
      value_minor:proposal.total_minor,
      currency:proposal.currency,
      owner_confirmed_written_acceptance:true,
    })),
  ]);
  if ((acceptanceWrites[0]?.meta?.changes ?? 0) === 0) {
    return c.json({ error:'PROPOSAL_NOT_AVAILABLE_FOR_ACCEPTANCE', message:'The approved proposal may have expired, changed state, already have a pending/paid deal, or the business may no longer be eligible.' },409);
  }
  return c.json({ id,status:'pending_payment',verification_status:'unverified',value_minor:proposal.total_minor,currency:proposal.currency },201);
});

api.post('/crm/deals/:id/verify-payment', async (c) => {
  const actor = c.get('member');
  if (actor.role !== 'owner') return c.json({ error:'OWNER_REQUIRED' },403);
  const dealId = c.req.param('id');
  const deal = await c.env.DB.prepare(
    'SELECT id,business_id,status,verification_status,value_minor,currency,customer_acceptance_ref FROM deals WHERE id=?',
  ).bind(dealId).first<{id:string;business_id:string;status:string;verification_status:string;value_minor:number;currency:string;customer_acceptance_ref:string|null}>();
  if (!deal) return c.json({ error:'DEAL_NOT_FOUND' },404);
  if (deal.status === 'won' || deal.verification_status === 'verified') return c.json({ error:'DEAL_ALREADY_VERIFIED' },409);
  if (!Number.isSafeInteger(deal.value_minor) || deal.value_minor <= 0 || !['PKR','USD'].includes(deal.currency)) {
    return c.json({error:'DEAL_VALUE_INVALID',message:'The stored deal amount or currency is invalid; resolve the approved proposal record before payment verification.'},409);
  }

  const body = await readJsonObject(c.req.raw);
  if (!body || !isValidPaymentEvidenceReference(body.payment_evidence_ref)) return c.json({ error:'PAYMENT_EVIDENCE_REQUIRED' },400);
  if (!hasOwnerVerifiedSaleAttestation(body,'owner_confirmed_payment_cleared')) return c.json({
    error:'OWNER_CLEARED_PAYMENT_ATTESTATION_REQUIRED',
    message:'The owner must independently verify that cleared funds were received in the business account before marking this deal Won.',
  },400);
  if (typeof body.paid_at !== 'string' || !body.paid_at.trim()) return c.json({error:'PAID_AT_REQUIRED',message:'Select the actual cleared-payment date and time in Karachi time.'},400);
  const paidAt = body.paid_at.trim();
  const complete = isSaleVerificationComplete({
    acceptanceReference:deal.customer_acceptance_ref || '',
    paymentEvidenceReference:body.payment_evidence_ref,
    paidAt,
  });
  if (!complete) return c.json({
    error:'SALE_VERIFICATION_INCOMPLETE',
    message:'A valid customer acceptance reference, payment evidence reference and non-future payment date are required.',
  },400);

  const paidAtIso = new Date(paidAt).toISOString();
  const evidenceRef = body.payment_evidence_ref.trim();
  const paymentMetadata = {
    deal_id:dealId,
    value_minor:deal.value_minor,
    currency:deal.currency,
    paid_at:paidAtIso,
    payment_evidence_ref:evidenceRef,
    owner_confirmed_payment_cleared:true,
  };
  // A conditional state change plus changes()-guarded audit writes makes concurrent retries idempotent.
  const paymentWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "UPDATE deals SET status='won',paid_at=?,payment_evidence_ref=?,verification_status='verified',verified_by_member_id=?,verified_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending_payment' AND verification_status='unverified' AND customer_acceptance_ref IS NOT NULL AND length(trim(customer_acceptance_ref))>=8 AND value_minor=? AND currency=?",
    ).bind(paidAtIso,evidenceRef,actor.id,dealId,deal.value_minor,deal.currency),
    c.env.DB.prepare(
      "UPDATE businesses SET pipeline_stage='won',updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes()>0",
    ).bind(deal.business_id),
    c.env.DB.prepare(
      "INSERT INTO lead_events(id,business_id,actor_type,actor_id,event_type,payload_json) SELECT ?,?,'member',?,'sale_payment_verified',? WHERE changes()>0",
    ).bind(crypto.randomUUID(),deal.business_id,actor.id,JSON.stringify(paymentMetadata)),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()>0",
    ).bind(crypto.randomUUID(),actor.id,'sale_payment_verified','deal',dealId,JSON.stringify({
      business_id:deal.business_id,
      value_minor:deal.value_minor,
      currency:deal.currency,
      payment_evidence_ref:evidenceRef,
      owner_confirmed_payment_cleared:true,
      paid_at:paidAtIso,
    })),
  ]);
  if ((paymentWrites[0]?.meta?.changes ?? 0) === 0) return c.json({ error:'DEAL_ALREADY_VERIFIED_OR_NOT_PENDING' },409);
  return c.json({success:true,status:'won',verification_status:'verified',value_minor:deal.value_minor,currency:deal.currency,paid_at:paidAtIso});
});


api.get('/services/:id/packages', async (c) => {
  const serviceId=c.req.param('id');
  const privileged=['owner','admin'].includes(c.get('member').role);
  const service=await c.env.DB.prepare('SELECT id,status FROM services WHERE id=?').bind(serviceId).first<{id:string;status:string}>();
  if(!service) return c.json({error:'SERVICE_NOT_FOUND'},404);
  if(!privileged && service.status!=='active') return c.json({packages:[]});
  const result=await c.env.DB.prepare(
    privileged
      ? 'SELECT id,service_id,name,description,scope_json,price_minor,currency,status,delivery_days_min,delivery_days_max,created_at,updated_at FROM service_packages WHERE service_id=? ORDER BY created_at DESC'
      : "SELECT id,service_id,name,description,scope_json,price_minor,currency,status,delivery_days_min,delivery_days_max,created_at,updated_at FROM service_packages WHERE service_id=? AND status='active' ORDER BY created_at DESC",
  ).bind(serviceId).all();
  return c.json({packages:result.results||[]});
});

api.post('/services/:id/packages', async (c) => {
  const actor=c.get('member');
  if(!permits(actor,['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const serviceId=c.req.param('id');
  const service=await c.env.DB.prepare('SELECT id,status FROM services WHERE id=?').bind(serviceId).first<{id:string;status:string}>();
  if(!service) return c.json({error:'SERVICE_NOT_FOUND'},404);
  const body=await readJsonObject(c.req.raw);
  if(!body || !validText(body.name,2,100)) return c.json({error:'PACKAGE_NAME_REQUIRED'},400);
  if(typeof body.price_minor!=='number' || !Number.isSafeInteger(body.price_minor) || body.price_minor<0) return c.json({error:'VALID_PACKAGE_PRICE_REQUIRED'},400);
  if(body.description!==undefined && (typeof body.description!=='string' || body.description.length>1500)) return c.json({error:'INVALID_PACKAGE_DESCRIPTION'},400);
  if(body.scope!==undefined && !Array.isArray(body.scope)) return c.json({error:'PACKAGE_SCOPE_MUST_BE_AN_ARRAY'},400);
  const scopeInput=body.scope===undefined?[]:body.scope as unknown[];
  if(scopeInput.length>30 || !scopeInput.every(v=>typeof v==='string' && v.trim().length>0 && v.length<=200)) {
    return c.json({error:'INVALID_PACKAGE_SCOPE'},400);
  }
  const scope=scopeInput.map(v=>(v as string).trim());
  for (const field of ['delivery_days_min','delivery_days_max'] as const) {
    const value=body[field];
    if(value!==undefined && value!==null && (!Number.isSafeInteger(value) || Number(value)<0)) {
      return c.json({error:'INVALID_DELIVERY_WINDOW'},400);
    }
  }
  const minDays=body.delivery_days_min===undefined || body.delivery_days_min===null?null:Number(body.delivery_days_min);
  const maxDays=body.delivery_days_max===undefined || body.delivery_days_max===null?null:Number(body.delivery_days_max);
  if(minDays!==null && maxDays!==null && maxDays<minDays) return c.json({error:'INVALID_DELIVERY_WINDOW'},400);
  const currency=body.currency===undefined?'PKR':body.currency;
  if(currency!=='PKR' && currency!=='USD') return c.json({error:'INVALID_PACKAGE_CURRENCY'},400);
  const id=crypto.randomUUID();
  const packageWrites = await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO service_packages(id,service_id,name,description,scope_json,price_minor,currency,status,delivery_days_min,delivery_days_max) SELECT ?,id,?,?, ?,?,?,'draft',?,? FROM services WHERE id=?",
    ).bind(id,body.name.trim(),typeof body.description==='string'?body.description.trim():'',JSON.stringify(scope),body.price_minor,currency,minDays,maxDays,serviceId),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'service_package_created','service_package',id,JSON.stringify({service_id:serviceId})),
  ]);
  if ((packageWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'SERVICE_NOT_FOUND'},404);
  return c.json({id,status:'draft'},201);
});

api.patch('/service-packages/:id', async (c) => {
  const actor=c.get('member');
  if(!permits(actor,['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const id=c.req.param('id');
  const existing=await c.env.DB.prepare(
    'SELECT sp.id,sp.service_id,sp.status,s.status AS service_status FROM service_packages sp JOIN services s ON s.id=sp.service_id WHERE sp.id=?',
  ).bind(id).first<{id:string;service_id:string;status:string;service_status:string}>();
  if(!existing) return c.json({error:'PACKAGE_NOT_FOUND'},404);
  if(existing.status==='active' && actor.role!=='owner') return c.json({error:'ACTIVE_PACKAGE_OWNER_ONLY'},403);
  const body=await readJsonObject(c.req.raw);
  if(!body) return c.json({error:'INVALID_JSON'},400);
  const updates:string[]=[];
  const values:(string|number|null)[]=[];
  if(body.name!==undefined) {
    if(!validText(body.name,2,100)) return c.json({error:'INVALID_PACKAGE_NAME'},400);
    updates.push('name=?'); values.push(body.name.trim());
  }
  if(body.description!==undefined) {
    if(typeof body.description!=='string' || body.description.length>1500) return c.json({error:'INVALID_PACKAGE_DESCRIPTION'},400);
    updates.push('description=?'); values.push(body.description.trim());
  }
  if(body.price_minor!==undefined) {
    if(typeof body.price_minor!=='number' || !Number.isSafeInteger(body.price_minor) || body.price_minor<0) return c.json({error:'INVALID_PACKAGE_PRICE'},400);
    updates.push('price_minor=?'); values.push(body.price_minor);
  }
  if(body.scope!==undefined) {
    if(!Array.isArray(body.scope) || body.scope.length>30 || !body.scope.every(v=>typeof v==='string' && v.trim().length>0 && v.length<=200)) return c.json({error:'INVALID_PACKAGE_SCOPE'},400);
    updates.push('scope_json=?'); values.push(JSON.stringify(body.scope.map(v=>(v as string).trim())));
  }
  if(body.status!==undefined) {
    if(!['draft','active','archived'].includes(String(body.status))) return c.json({error:'INVALID_PACKAGE_STATUS'},400);
    if(body.status==='active' && actor.role!=='owner') return c.json({error:'OWNER_APPROVAL_REQUIRED'},403);
    if(body.status==='active' && existing.service_status!=='active') return c.json({error:'SERVICE_MUST_BE_ACTIVE_FIRST'},409);
    updates.push('status=?'); values.push(String(body.status));
  }
  if(!updates.length) return c.json({error:'NO_CHANGES'},400);
  updates.push('updated_at=CURRENT_TIMESTAMP'); values.push(id);
  let whereSql = ' WHERE id=?';
  if (actor.role !== 'owner') whereSql += " AND status!='active'";
  if (body.status === 'active') {
    whereSql += " AND EXISTS (SELECT 1 FROM services WHERE id=? AND status='active')";
    values.push(existing.service_id);
  }
  const updateWrites = await c.env.DB.batch([
    c.env.DB.prepare('UPDATE service_packages SET '+updates.join(',')+whereSql).bind(...values),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'service_package_updated','service_package',id,JSON.stringify({fields:updates.map(x=>x.split('=')[0])})),
  ]);
  if ((updateWrites[0]?.meta?.changes ?? 0) === 0) {
    return c.json({error:body.status==='active'?'SERVICE_MUST_BE_ACTIVE_FIRST':'PACKAGE_UPDATE_CONFLICT'},409);
  }
  return c.json({success:true});
});

api.get('/analytics/overview', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const [businesses,qualified,open,wonPkr,wonUsd,pendingDeals,activeServices] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) AS total FROM businesses').first<{total:number}>(),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM businesses WHERE pipeline_stage='qualified'").first<{total:number}>(),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM businesses WHERE pipeline_stage NOT IN ('won','lost','suppressed')").first<{total:number}>(),
    c.env.DB.prepare("SELECT COALESCE(SUM(value_minor),0) AS total_minor,COUNT(*) AS deals FROM deals WHERE status='won' AND verification_status='verified' AND currency='PKR'").first<{total_minor:number;deals:number}>(),
    c.env.DB.prepare("SELECT COALESCE(SUM(value_minor),0) AS total_minor,COUNT(*) AS deals FROM deals WHERE status='won' AND verification_status='verified' AND currency='USD'").first<{total_minor:number;deals:number}>(),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM deals WHERE status='pending_payment'").first<{total:number}>(),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM services WHERE status='active'").first<{total:number}>(),
  ]);
  return c.json({
    total_businesses:businesses?.total||0, qualified_businesses:qualified?.total||0,
    open_opportunities:open?.total||0,
    verified_revenue:{PKR_minor:wonPkr?.total_minor||0,PKR_deals:wonPkr?.deals||0,USD_minor:wonUsd?.total_minor||0,USD_deals:wonUsd?.deals||0},
    pending_payment_deals:pendingDeals?.total||0, active_services:activeServices?.total||0,
  });
});

async function settingValue(db:D1Database, key:string):Promise<unknown> {
  const row=await db.prepare('SELECT value_json FROM workspace_settings WHERE setting_key=?').bind(key).first<{value_json:string}>();
  if (!row) return null;
  try { return JSON.parse(row.value_json) as unknown; } catch { return row.value_json; }
}

async function loadOrbitQueueAudit(db:D1Database, generatedAt:Date) {
  const [paused,taskResult]=await Promise.all([
    settingValue(db,'agents_globally_paused'),
    db.prepare(
      `SELECT t.id,t.agent_id,a.name AS agent_name,a.role AS agent_role,
        a.enabled AS agent_enabled,a.status AS agent_status,t.task_type,t.status,
        t.run_after,t.lease_until,t.claim_token,t.attempts,t.last_error_code,t.input_json
      FROM tasks t JOIN agents a ON a.id=t.agent_id
      WHERE t.status IN ('queued','running','failed')
      ORDER BY t.run_after ASC,t.priority ASC LIMIT 200`,
    ).all<OrbitTaskSnapshot>(),
  ]);
  const dependencyResult = await db.prepare(
    `SELECT child.id AS task_id,CAST(dependency.value AS TEXT) AS dependency_id,
      dependency.type AS dependency_type,COALESCE(parent.status,'missing') AS prerequisite_status
    FROM tasks child
    JOIN json_each(
      CASE
        WHEN json_valid(child.input_json)=0 THEN '{"depends_on":[]}'
        WHEN json_type(child.input_json)<>'object' THEN '{"depends_on":[]}'
        WHEN json_type(child.input_json,'$.depends_on')='array' THEN child.input_json
        ELSE '{"depends_on":[]}'
      END,
      '$.depends_on'
    ) AS dependency ON 1=1
    LEFT JOIN tasks parent ON parent.id=dependency.value
    WHERE child.status IN ('queued','running','failed')`,
  ).all<OrbitDependencySnapshot>();
  return buildOrbitQueueAudit(
    taskResult.results||[],
    paused!==false,
    generatedAt.toISOString(),
    dependencyResult.results||[],
  );
}

async function loadEchoDraftDigest(db:D1Database, generatedAt:Date) {
  const agencyProfile=await db.prepare('SELECT display_name,legal_name,identity_verified FROM agency_profile WHERE id=1').first<{display_name:string;legal_name:string|null;identity_verified:number}>();
  if (agencyProfile?.identity_verified !== 1 || !agencyProfile.legal_name?.trim()) {
    return {
      agent:'ECHO',
      mode:'internal_only',
      generated_at:generatedAt.toISOString(),
      total:0,
      drafts:[],
      suppressed_count:0,
      notes:['ECHO is held until the Owner records an evidence-backed agency identity attestation. No message was sent or queued.'],
    };
  }
  const agencyName=agencyProfile?.display_name?.trim() || 'Brandwala Digital Studio';
  const eligible=await db.prepare(
    `WITH active_permission AS (
      SELECT cp.id,cp.contact_id,cp.channel,cp.evidence_ref,
        ROW_NUMBER() OVER (PARTITION BY cp.contact_id,cp.channel,cp.purpose ORDER BY cp.captured_at DESC,cp.id DESC) AS permission_rank
      FROM contact_permissions cp
      WHERE cp.purpose=? AND cp.status='granted' AND cp.revoked_at IS NULL
        AND (cp.expires_at IS NULL OR cp.expires_at>CURRENT_TIMESTAMP)
        AND length(trim(cp.evidence_ref))>=8
    ),
    latest_inbound AS (
      SELECT m.id AS message_id,m.body,m.created_at,c.id AS conversation_id,
        c.channel,c.contact_id,b.name AS business_name,
        ct.display_name AS contact_name,ct.business_email,ct.business_phone,ct.public_source_url,
        CASE WHEN c.channel='website' THEN 'website_chat' ELSE c.channel END AS permission_channel,
        ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY m.created_at DESC,m.id DESC) AS message_rank
      FROM messages m
      JOIN conversations c ON c.id=m.conversation_id
      JOIN businesses b ON b.id=c.business_id
      JOIN contacts ct ON ct.id=c.contact_id AND ct.business_id=c.business_id
      WHERE m.direction='inbound' AND c.status='open'
        AND c.contact_id IS NOT NULL
        AND c.channel IN ('email','whatsapp','phone','website','website_chat')
        AND ( (c.channel='email' AND length(trim(COALESCE(ct.business_email,'')))>0)
          OR (c.channel IN ('whatsapp','phone') AND length(trim(COALESCE(ct.business_phone,'')))>0)
          OR (c.channel IN ('website','website_chat') AND length(trim(COALESCE(ct.public_source_url,'')))>0) )
        AND NOT EXISTS (SELECT 1 FROM messages out WHERE out.conversation_id=c.id AND out.direction='outbound')
    )
    SELECT li.message_id,li.conversation_id,li.body,li.business_name,li.contact_name,
      li.permission_channel,li.contact_id,li.business_email,li.business_phone,li.public_source_url,
      ap.id AS permission_id,ap.evidence_ref
    FROM latest_inbound li
    JOIN active_permission ap ON ap.contact_id=li.contact_id
      AND ap.channel=li.permission_channel AND ap.permission_rank=1
    WHERE li.message_rank=1
    ORDER BY li.created_at DESC
    LIMIT 10`,
  ).bind(ECHO_PERMISSION_PURPOSE).all<{
    message_id:string;conversation_id:string;body:string;business_name:string;
    contact_name:string|null;permission_channel:'email'|'whatsapp'|'phone'|'website_chat';
    contact_id:string;business_email:string|null;business_phone:string|null;public_source_url:string|null;
    permission_id:string;evidence_ref:string;
  }>();
  const candidates=eligible.results||[];
  const fingerprinted=await Promise.all(candidates.map(async message=>{
    const routeAvailable=contactSupportsPermissionChannel({
      business_email:message.business_email,
      business_phone:message.business_phone,
      public_source_url:message.public_source_url,
    },message.permission_channel);
    return {
      message,
      routeAvailable,
      fingerprint:routeAvailable?await createContactFingerprint({
        channel:message.permission_channel,
        email:message.business_email,
        phone:message.business_phone,
        contact_id:message.contact_id,
      }):null,
    };
  }));
  // The digest is capped at ten candidates; probe the indexed unique channel/fingerprint
  // key per candidate rather than loading the entire workspace suppression table.
  const suppressionMatches=await Promise.all(fingerprinted.map(({message,fingerprint})=>fingerprint
    ? db.prepare('SELECT id FROM suppression_list WHERE contact_fingerprint=? AND channel=? LIMIT 1')
        .bind(fingerprint,message.permission_channel).first<{id:string}>()
    : Promise.resolve(null)));
  const allowed=fingerprinted.filter((item,index)=>item.routeAvailable && item.fingerprint && !suppressionMatches[index]);
  const suppressedCount=candidates.length-allowed.length;
  const drafts=allowed.map(({message})=>({
    message_id:message.message_id,
    conversation_id:message.conversation_id,
    permission_id:message.permission_id,
    permission_purpose:ECHO_PERMISSION_PURPOSE,
    draft:buildEchoDraft({
      business_name:agencyName,
      contact_name:message.contact_name,
      channel:message.permission_channel,
      customer_message:message.body,
    }),
  }));
  return {
    agent:'ECHO',
    mode:'internal_only',
    generated_at:generatedAt.toISOString(),
    total:drafts.length,
    drafts,
    suppressed_count:suppressedCount,
    notes:[
      'Only the latest inbound message in an open conversation with an active evidence-backed permission for the exact channel is included.',
      'The conversation must have a linked contact, channel details and no existing outbound reply.',
      'The workspace suppression list is checked using versioned channel-specific SHA-256 fingerprints; suppressed or un-fingerprintable contacts are withheld.',
      'Drafts are deterministic internal scaffolds; they include the inbound customer text verbatim and require owner review.',
      'No email, WhatsApp, phone or website message is sent or queued; no customer is contacted.',
    ],
  };
}

async function loadLensEvidenceDigest(db:D1Database, generatedAt:Date) {
  const result=await db.prepare(
    `SELECT s.id,s.business_id,b.name AS business_name,s.source_url,s.source_name,
      s.collection_method,s.evidence_summary,s.captured_at,s.status,
      (SELECT json_extract(le.payload_json,'$.review_note')
        FROM lead_events le
        WHERE le.business_id=s.business_id AND le.event_type='source_reviewed'
          AND json_extract(le.payload_json,'$.source_id')=s.id
        ORDER BY le.created_at DESC LIMIT 1) AS review_note,
      (SELECT le.actor_id
        FROM lead_events le
        WHERE le.business_id=s.business_id AND le.event_type='source_reviewed'
          AND json_extract(le.payload_json,'$.source_id')=s.id
        ORDER BY le.created_at DESC LIMIT 1) AS reviewed_by_member_id,
      (SELECT le.created_at
        FROM lead_events le
        WHERE le.business_id=s.business_id AND le.event_type='source_reviewed'
          AND json_extract(le.payload_json,'$.source_id')=s.id
        ORDER BY le.created_at DESC LIMIT 1) AS reviewed_at
    FROM sources s JOIN businesses b ON b.id=s.business_id
    ORDER BY s.captured_at DESC LIMIT 200`,
  ).all<LensSourceRecord>();
  return buildLensEvidenceDigest(result.results||[],generatedAt.toISOString());
}

async function loadScoutSourceReadiness(db:D1Database, generatedAt:Date) {
  const result=await db.prepare(
    'SELECT id,name,source_type,base_url,terms_url,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,review_notes,approved_by_member_id,reviewed_at FROM source_registry ORDER BY name ASC LIMIT 100',
  ).all<ScoutSourceRecord>();
  return buildScoutSourceReadiness(result.results||[],generatedAt.toISOString());
}

async function loadStudioReadinessDigest(db:D1Database, generatedAt:Date) {
  const [requests,packages]=await Promise.all([
    db.prepare(
      "SELECT d.id AS discovery_record_id,d.business_id,b.name AS business_name,d.interaction_date,d.confirmed_need,d.requested_scope,d.proposal_request_evidence,d.timeline,d.budget_context FROM discovery_records d JOIN businesses b ON b.id=d.business_id WHERE d.proposal_requested=1 AND d.decision_maker_status='confirmed' AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.discovery_record_id=d.id AND p.status NOT IN ('declined','expired','withdrawn')) ORDER BY d.interaction_date DESC LIMIT 100",
    ).all<StudioProposalRequest>(),
    db.prepare(
      "SELECT p.id AS service_package_id,p.service_id,p.name,p.description,p.scope_json,p.price_minor,p.currency,p.delivery_days_min,p.delivery_days_max,s.name AS service_name FROM service_packages p JOIN services s ON s.id=p.service_id WHERE p.status='active' AND s.status='active' AND p.price_minor>0 ORDER BY s.name,p.name",
    ).all<StudioActivePackage & {scope_json:string}>(),
  ]);
  return buildStudioReadinessDigest(requests.results||[],packages.results||[],generatedAt.toISOString());
}

async function loadSignalReviewDigest(db:D1Database, generatedAt:Date) {
  const result=await db.prepare(
    `WITH latest_score AS (
      SELECT ls.id,ls.business_id,b.name AS business_name,ls.score,ls.priority,ls.factors_json,ls.scored_at,
        ROW_NUMBER() OVER (PARTITION BY ls.business_id ORDER BY ls.scored_at DESC,ls.id DESC) AS row_num
      FROM lead_scores ls
      JOIN businesses b ON b.id=ls.business_id
    )
    SELECT id,business_id,business_name,score,priority,factors_json,scored_at
    FROM latest_score
    WHERE row_num=1
    ORDER BY scored_at DESC,business_name ASC
    LIMIT 100`,
  ).all<{
    id:string;business_id:string;business_name:string;score:number;
    priority:string;factors_json:string;scored_at:string;
  }>();
  const report=buildSignalReview(result.results||[],generatedAt.toISOString());
  return {
    ...report,
    items:report.items.map(item=>({
      ...item,
      notes:[
        ...item.notes,
        'The latest score snapshot is selected per business; older score history is not modified.',
      ],
    })),
  };
}

async function loadRelayHandoverDigest(db:D1Database, generatedAt:Date) {
  const result=await db.prepare(
    `WITH latest_inbound AS (
      SELECT m.id AS message_id,m.conversation_id,m.body,m.created_at,
        c.channel,c.business_id,b.name AS business_name,
        ROW_NUMBER() OVER (PARTITION BY m.conversation_id ORDER BY m.created_at DESC,m.id DESC) AS row_num
      FROM messages m
      JOIN conversations c ON c.id=m.conversation_id
      JOIN businesses b ON b.id=c.business_id
      WHERE m.direction='inbound' AND c.status='open'
    )
    SELECT message_id,conversation_id,business_id,business_name,channel,body,created_at
    FROM latest_inbound
    WHERE row_num=1
    ORDER BY created_at DESC
    LIMIT 50`,
  ).all<{
    message_id:string;conversation_id:string;business_id:string;
    business_name:string;channel:'email'|'whatsapp'|'phone'|'in_person'|'website'|'other';
    body:string;created_at:string;
  }>();
  const handovers=(result.results||[]).map(message=>({
    message_id:message.message_id,
    conversation_id:message.conversation_id,
    business_id:message.business_id,
    ...buildRelayHandover({
      business_name:message.business_name,
      channel:message.channel,
      body:message.body,
      recorded_at:message.created_at,
    }),
  }));
  return {
    agent:'RELAY',
    mode:'internal_only',
    generated_at:generatedAt.toISOString(),
    total:handovers.length,
    handovers,
    notes:[
      'Each item is the latest verbatim inbound message in an open conversation.',
      'Handover requires a human owner or assigned operator review.',
      'No intent, urgency, sentiment, consent or commitment is inferred; no reply or notification is sent.',
    ],
  };
}

async function loadCloserDigest(db:D1Database, generatedAt:Date) {
  const result=await db.prepare(
    `WITH latest_discovery AS (
      SELECT d.id AS discovery_record_id,d.business_id,b.name AS business_name,
        d.interaction_date,d.decision_maker_status,d.interest_level,d.confirmed_need,
        d.requested_scope,d.timeline,d.budget_context,d.proposal_requested,
        d.proposal_request_evidence,d.next_step,d.follow_up_on,
        ROW_NUMBER() OVER (PARTITION BY d.business_id ORDER BY d.interaction_date DESC,d.created_at DESC,d.id DESC) AS row_num
      FROM discovery_records d
      JOIN businesses b ON b.id=d.business_id
    )
    SELECT discovery_record_id,business_id,business_name,interaction_date,
      decision_maker_status,interest_level,confirmed_need,requested_scope,timeline,
      budget_context,proposal_requested,proposal_request_evidence,next_step,follow_up_on
    FROM latest_discovery
    WHERE row_num=1
    ORDER BY interaction_date DESC,business_name ASC
    LIMIT 50`,
  ).all<CloserDiscovery & {discovery_record_id:string;business_id:string;business_name:string}>();
  const records=result.results||[];
  return {
    agent:'CLOSER',
    mode:'internal_only',
    generated_at:generatedAt.toISOString(),
    total:records.length,
    summaries:records.map(record=>({
      discovery_record_id:record.discovery_record_id,
      business_id:record.business_id,
      business_name:record.business_name,
      ...buildCloserSummary(record),
    })),
    notes:[
      'Guidance is deterministic and based only on the latest saved customer-discovery record per business.',
      'Unknown need, budget, timeline, decision-maker status and interest remain unknown; nothing is inferred.',
      'No proposal is created, no message is sent and no customer is contacted.',
    ],
  };
}

async function loadPulseReport(db:D1Database, now:Date) {
  const asOfParts=new Intl.DateTimeFormat('en-CA',{
    timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit',
  }).formatToParts(now);
  const asOf=asOfParts.find(part=>part.type==='year')!.value+'-'+
    asOfParts.find(part=>part.type==='month')!.value+'-'+
    asOfParts.find(part=>part.type==='day')!.value;
  const result=await db.prepare(
    `WITH latest_discovery AS (
      SELECT d.id AS discovery_record_id,d.business_id,b.name AS business_name,
        d.interaction_date,d.next_step,d.follow_up_on,
        ROW_NUMBER() OVER (PARTITION BY d.business_id ORDER BY d.interaction_date DESC,d.created_at DESC,d.id DESC) AS row_num
      FROM discovery_records d
      JOIN businesses b ON b.id=d.business_id
    ), reviewed_followups AS (
      SELECT business_id,
        json_extract(payload_json,'$.discovery_record_id') AS discovery_record_id,
        MAX(json_extract(payload_json,'$.reviewed_at')) AS reviewed_at
      FROM lead_events
      WHERE event_type='pulse_follow_up_reviewed'
      GROUP BY business_id,json_extract(payload_json,'$.discovery_record_id')
    )
    SELECT latest_discovery.discovery_record_id,latest_discovery.business_id,
      latest_discovery.business_name,latest_discovery.interaction_date,
      latest_discovery.next_step,latest_discovery.follow_up_on,reviewed_followups.reviewed_at
    FROM latest_discovery
    LEFT JOIN reviewed_followups
      ON reviewed_followups.business_id=latest_discovery.business_id
      AND reviewed_followups.discovery_record_id=latest_discovery.discovery_record_id
    WHERE latest_discovery.row_num=1
      AND latest_discovery.follow_up_on IS NOT NULL
      AND trim(latest_discovery.follow_up_on)!=''
    ORDER BY latest_discovery.follow_up_on ASC,latest_discovery.business_name ASC
    LIMIT 200`,
  ).all<PulseFollowUpRecord>();
  return buildPulseReport(result.results||[],asOf);
}

async function runScheduledAgentTask(env:Bindings, task:TaskRow, now:Date):Promise<void> {
  const runId=crypto.randomUUID();
  const startedSummary=task.task_type==='beacon_snapshot'
    ? 'BEACON read-only snapshot started; database reads only.'
    : task.task_type==='pulse_digest'
      ? 'PULSE read-only follow-up digest started; customer-agreed dates only.'
      : task.task_type==='closer_digest'
        ? 'CLOSER deterministic discovery summary started; saved CRM facts only.'
        : task.task_type==='relay_handover_digest'
          ? 'RELAY verbatim inbound handover digest started; human review only.'
          : task.task_type==='signal_review_digest'
            ? 'SIGNAL stored-score consistency review started; no rescore or priority update.'
            : task.task_type==='studio_readiness_digest'
              ? 'STUDIO read-only proposal readiness scan started; no draft or send.'
              : task.task_type==='scout_source_readiness_digest'
                ? 'SCOUT source-registry readiness check started; no external source fetch.'
                : task.task_type==='lens_evidence_digest'
                  ? 'LENS saved-source evidence audit started; no website fetch or rescore.'
                  : task.task_type==='echo_draft_digest'
                    ? 'ECHO internal draft preparation started; active channel permission required.'
                    : task.task_type==='orbit_queue_audit'
                      ? 'ORBIT read-only queue audit started; no task changes or handoffs.'
                      : 'Bounded dry-run started; no AI, discovery, or outbound communication.';
  if (!isAllowedAgentTask(task.agent_role,task.task_type)) return;
  const runStart=await env.DB.prepare(
    `INSERT INTO agent_runs(id,agent_id,task_id,status,summary) SELECT ?,?,?, 'running',? WHERE EXISTS (SELECT 1 FROM tasks t JOIN agents a ON a.id=t.agent_id WHERE t.id=? AND t.agent_id=? AND t.claim_token=? AND t.status='running' AND a.role=? AND a.enabled=1 AND a.status='dry_run' AND (t.task_type='dry_run' OR (a.role='manager' AND t.task_type='orbit_queue_audit') OR (a.role='lead_discovery' AND t.task_type='scout_source_readiness_digest') OR (a.role='research' AND t.task_type='lens_evidence_digest') OR (a.role='qualification' AND t.task_type='signal_review_digest') OR (a.role='outreach' AND t.task_type='echo_draft_digest') OR (a.role='conversations' AND t.task_type='relay_handover_digest') OR (a.role='sales_support' AND t.task_type='closer_digest') OR (a.role='follow_up' AND t.task_type='pulse_digest') OR (a.role='proposals' AND t.task_type='studio_readiness_digest') OR (a.role='analytics' AND t.task_type='beacon_snapshot')) AND (${TASK_DEPENDENCY_CLAIM_GUARD})) AND EXISTS (SELECT 1 FROM workspace_settings WHERE setting_key='agents_globally_paused' AND value_json='false')`
  ).bind(runId,task.agent_id,task.id,startedSummary,task.id,task.agent_id,task.claim_token,task.agent_role).run();
  if ((runStart.meta?.changes ?? 0) === 0) return;
  try {
    if (!isAllowedAgentTask(task.agent_role,task.task_type)) throw new Error('TASK_TYPE_NOT_ALLOWED');
    const result=task.task_type==='beacon_snapshot'
      ? await buildBeaconReport(env.DB,now.toISOString())
      : task.task_type==='pulse_digest'
        ? await loadPulseReport(env.DB,now)
        : task.task_type==='closer_digest'
          ? await loadCloserDigest(env.DB,now)
          : task.task_type==='relay_handover_digest'
            ? await loadRelayHandoverDigest(env.DB,now)
            : task.task_type==='signal_review_digest'
              ? await loadSignalReviewDigest(env.DB,now)
              : task.task_type==='studio_readiness_digest'
                ? await loadStudioReadinessDigest(env.DB,now)
                : task.task_type==='scout_source_readiness_digest'
                  ? await loadScoutSourceReadiness(env.DB,now)
                  : task.task_type==='lens_evidence_digest'
                    ? await loadLensEvidenceDigest(env.DB,now)
                    : task.task_type==='echo_draft_digest'
                      ? await loadEchoDraftDigest(env.DB,now)
                      : task.task_type==='orbit_queue_audit'
                        ? await loadOrbitQueueAudit(env.DB,now)
                        : {
                          mode:'dry_run',
                          agent_id:task.agent_id,
                          task_id:task.id,
                          processed_at:now.toISOString(),
                          lead_discovery:'not_run',
                          ai_calls:0,
                          outbound_messages:0,
                          summary:'Scheduler heartbeat completed. No external source was accessed and no customer was contacted.',
                        };
    const summary=task.task_type==='beacon_snapshot'
      ? 'Read-only BEACON workspace snapshot completed. No records were changed and no external services were called.'
      : task.task_type==='pulse_digest'
        ? 'Read-only PULSE digest completed from the latest recorded customer-agreed follow-up dates. No customer was notified.'
        : task.task_type==='closer_digest'
          ? 'Deterministic CLOSER discovery digest completed from saved customer statements only. No proposals or messages were created.'
          : task.task_type==='relay_handover_digest'
            ? 'RELAY verbatim inbound handover digest completed. Human review remains required; no reply or notification was sent.'
            : task.task_type==='signal_review_digest'
              ? 'SIGNAL read-only review completed. Existing scores and CRM priorities were not changed.'
              : task.task_type==='studio_readiness_digest'
                ? 'STUDIO read-only readiness scan completed. No proposal draft was created or sent.'
                : task.task_type==='scout_source_readiness_digest'
                  ? 'SCOUT source readiness scan completed from registry metadata only. No website/API was fetched and no lead was added.'
                  : task.task_type==='lens_evidence_digest'
                    ? 'LENS evidence audit completed from saved source records only. No website was fetched. No score was changed.'
                    : task.task_type==='echo_draft_digest'
                      ? 'ECHO prepared internal drafts only for active evidence-backed response permissions. No message was sent or queued.'
                      : task.task_type==='orbit_queue_audit'
                        ? 'ORBIT queue audit completed. No task was claimed, enqueued, retried, repaired or cancelled.'
                        : 'Scheduler heartbeat completed. No external source was accessed and no customer was contacted.';
    const output=JSON.stringify({
      ...result,
      task_id:task.id,
      processed_at:now.toISOString(),
      ai_calls:0,
      outbound_messages:0,
    });
    const completedAt=new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare("UPDATE tasks SET status='succeeded',output_json=?,claim_token=NULL,lease_until=NULL,completed_at=?,last_error_code=NULL WHERE id=? AND claim_token=? AND status='running'")
        .bind(output,completedAt,task.id,task.claim_token),
      env.DB.prepare(
        "UPDATE agent_runs SET status=CASE WHEN changes() > 0 THEN 'succeeded' WHEN (SELECT status FROM tasks WHERE id=?)='cancelled' THEN 'cancelled' ELSE 'failed' END,finished_at=?,summary=CASE WHEN changes() > 0 THEN ? WHEN (SELECT status FROM tasks WHERE id=?)='cancelled' THEN 'STOP ALL cancelled the task before completion.' ELSE 'Task claim was lost before completion.' END WHERE id=? AND status='running'",
      ).bind(task.id,completedAt,summary,task.id,runId),
    ]);
  } catch (error) {
    const message=error instanceof Error?error.message:'AGENT_TASK_FAILED';
    const retryable=message!=='TASK_TYPE_NOT_ALLOWED' && task.attempts < task.max_attempts;
    const delay=retryable?retryDelayMinutes(Math.max(1,task.attempts)):0;
    const retryAt=new Date(now.getTime()+delay*60_000).toISOString();
    const nextStatus=retryable?'queued':'failed';
    const completedAt=retryable?null:new Date().toISOString();
    const failureAt=new Date().toISOString();
    const runStatus=retryable?'retry_queued':'failed';
    const runSummary=retryable?'Retry queued after bounded backoff.':'Task failed or exhausted its retry limit.';
    await env.DB.batch([
      env.DB.prepare("UPDATE tasks SET status=?,run_after=?,claim_token=NULL,lease_until=NULL,last_error_code=?,completed_at=? WHERE id=? AND claim_token=? AND status='running'")
        .bind(nextStatus,retryAt,message.slice(0,120),completedAt,task.id,task.claim_token),
      env.DB.prepare(
        "UPDATE agent_runs SET status=CASE WHEN changes() > 0 THEN ? WHEN (SELECT status FROM tasks WHERE id=?)='cancelled' THEN 'cancelled' ELSE 'failed' END,finished_at=?,error_code=CASE WHEN changes() > 0 THEN ? ELSE 'CLAIM_LOST' END,summary=CASE WHEN changes() > 0 THEN ? WHEN (SELECT status FROM tasks WHERE id=?)='cancelled' THEN 'STOP ALL cancelled the task before failure handling.' ELSE 'Task claim was lost before failure handling.' END WHERE id=? AND status='running'",
      ).bind(runStatus,task.id,failureAt,message.slice(0,120),runSummary,task.id,runId),
    ]);
  }
}

async function runScheduler(env:Bindings, scheduledAt:Date, onlyAgentId?:string, onlyTaskId?:string):Promise<void> {
  const globalPause=await settingValue(env.DB,'agents_globally_paused');
  if (globalPause !== false) return;
  const nowIso=scheduledAt.toISOString();
  // A scoped manual Preview invocation never creates daily tasks for other agents.
  if (!onlyAgentId) {
    const agents=await env.DB.prepare("SELECT id,name,role,timezone,schedule_json FROM agents WHERE enabled=1 AND status='dry_run'")
      .all<Pick<AgentRow,'id'|'name'|'role'|'timezone'|'schedule_json'>>();
    for (const agent of agents.results||[]) {
    try {
      const schedule=JSON.parse(agent.schedule_json||'{}') as {wake_time?:string;mode?:string};
      if (schedule.mode!=='dry_run' || !schedule.wake_time) continue;
      const taskType=getScheduledAgentTaskType(agent.role);
      if (!taskType || !isAllowedAgentTask(agent.role,taskType)) continue;
      const local=getDailyScheduleState(scheduledAt,agent.timezone||'Asia/Karachi',schedule.wake_time);
      if (!local.due) continue;
      const idempotencyKey='daily-'+taskType+':'+agent.id+':'+local.localDate;
      await env.DB.prepare("INSERT OR IGNORE INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) SELECT ?,?,?, 'queued',50,?,?,?,3 WHERE EXISTS (SELECT 1 FROM workspace_settings WHERE setting_key='agents_globally_paused' AND value_json='false') AND EXISTS (SELECT 1 FROM agents WHERE id=? AND enabled=1 AND status='dry_run' AND role=? AND timezone IS ? AND schedule_json IS ?)")
        .bind(crypto.randomUUID(),agent.id,taskType,JSON.stringify({source:'daily_schedule',local_date:local.localDate,wake_time:schedule.wake_time,timezone:agent.timezone,agent_role:agent.role}),idempotencyKey,nowIso,agent.id,agent.role,agent.timezone,agent.schedule_json).run();
    } catch {
      // Invalid per-agent schedule is ignored safely; the owner can correct it in settings.
    }
    }
  }
  // A one-task Preview run must not reclaim or mutate unrelated task leases.
  if (!onlyAgentId) {
    const expired=await env.DB.prepare("SELECT id,attempts,max_attempts FROM tasks WHERE status='running' AND (lease_until IS NULL OR lease_until<=?) LIMIT 10")
      .bind(nowIso).all<{id:string;attempts:number;max_attempts:number}>();
    for (const task of expired.results||[]) {
    const canRetry=task.attempts<task.max_attempts;
    const retryAt=new Date(scheduledAt.getTime()+(canRetry?retryDelayMinutes(Math.max(1,task.attempts)):0)*60_000).toISOString();
    await env.DB.batch([
      env.DB.prepare("UPDATE tasks SET status=?,run_after=?,claim_token=NULL,lease_until=NULL,last_error_code='LEASE_EXPIRED',completed_at=? WHERE id=? AND status='running' AND (lease_until IS NULL OR lease_until<=?)")
        .bind(canRetry?'queued':'failed',retryAt,canRetry?null:nowIso,task.id,nowIso),
      env.DB.prepare("UPDATE agent_runs SET status='failed',finished_at=?,error_code='LEASE_EXPIRED',summary=? WHERE task_id=? AND status='running' AND changes() > 0")
        .bind(nowIso,canRetry?'Task lease expired; task requeued for retry.':'Task lease expired and retry limit was exhausted.',task.id),
    ]);
    }
  }
  // Claim one task at a time. A second task must not consume its lease while waiting
  // behind the first task's sequential execution.
  for (let claimIndex=0; claimIndex<2; claimIndex++) {
    const claimToken=crypto.randomUUID();
    const leaseStartedAt=new Date();
    const leaseUntil=new Date(leaseStartedAt.getTime()+120_000).toISOString();
    await env.DB.prepare(
      `UPDATE tasks SET status='running',claim_token=?,lease_until=?,attempts=attempts+1 WHERE status='queued' AND id IN (SELECT t.id FROM tasks t JOIN agents a ON a.id=t.agent_id WHERE t.status='queued' AND t.run_after<=? AND a.enabled=1 AND a.status='dry_run' AND ((t.task_type='dry_run' AND a.role IN ('manager','lead_discovery','research','qualification','outreach','conversations','sales_support','follow_up','proposals','analytics')) OR (t.task_type='beacon_snapshot' AND a.role='analytics') OR (t.task_type='pulse_digest' AND a.role='follow_up') OR (t.task_type='closer_digest' AND a.role='sales_support') OR (t.task_type='relay_handover_digest' AND a.role='conversations') OR (t.task_type='signal_review_digest' AND a.role='qualification') OR (t.task_type='studio_readiness_digest' AND a.role='proposals') OR (t.task_type='scout_source_readiness_digest' AND a.role='lead_discovery') OR (t.task_type='lens_evidence_digest' AND a.role='research') OR (t.task_type='echo_draft_digest' AND a.role='outreach') OR (t.task_type='orbit_queue_audit' AND a.role='manager')) AND EXISTS (SELECT 1 FROM workspace_settings WHERE setting_key='agents_globally_paused' AND value_json='false') AND (? IS NULL OR t.agent_id=?) AND (? IS NULL OR t.id=?) AND (${TASK_DEPENDENCY_CLAIM_GUARD}) ORDER BY t.priority ASC,t.run_after ASC LIMIT 1)`
    ).bind(claimToken,leaseUntil,nowIso,onlyAgentId??null,onlyAgentId??null,onlyTaskId??null,onlyTaskId??null).run();
    const claimed=await env.DB.prepare("SELECT t.*,a.role AS agent_role FROM tasks t JOIN agents a ON a.id=t.agent_id WHERE t.status='running' AND t.claim_token=? ORDER BY t.priority ASC,t.run_after ASC")
      .bind(claimToken).all<TaskRow>();
    if (!(claimed.results||[]).length) break;
    for (const task of claimed.results||[]) await runScheduledAgentTask(env,task,scheduledAt);
  }
}

api.get('/agents/beacon/report', async (c) => {
  const member=c.get('member');
  if(!permits(member,['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  return c.json(await buildBeaconReport(c.env.DB));
});

api.get('/agents/orbit/report', async (c) => {
  const member=c.get('member');
  if(!permits(member,['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  return c.json(await loadOrbitQueueAudit(c.env.DB,new Date()));
});

type OrbitHandoffApprovalRow = {
  id:string;
  task_id:string;
  draft_json:string;
  status:string;
};

api.get('/approvals', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const result=await c.env.DB.prepare(
    `SELECT ap.id,ap.task_id AS parent_task_id,parent.task_type AS parent_task_type,
      parent_agent.name AS parent_agent_name,ap.status,
      json_extract(ap.draft_json,'$.target_agent_id') AS target_agent_id,
      json_extract(ap.draft_json,'$.target_agent_name') AS target_agent_name,
      json_extract(ap.draft_json,'$.target_role') AS target_role,
      json_extract(ap.draft_json,'$.task_type') AS task_type,
      target.enabled AS target_enabled,target.status AS target_agent_status,
      child.id AS child_task_id,child.status AS child_task_status,
      COALESCE((SELECT MIN(al.created_at) FROM audit_log al
        WHERE al.entity_type='approval' AND al.entity_id=ap.id
          AND al.action='orbit_handoff_proposed'),CURRENT_TIMESTAMP) AS requested_at,
      ap.decided_at,ap.decision_reason
    FROM approvals ap
    JOIN tasks parent ON parent.id=ap.task_id
    JOIN agents parent_agent ON parent_agent.id=parent.agent_id
    LEFT JOIN agents target ON target.id=json_extract(ap.draft_json,'$.target_agent_id')
    LEFT JOIN tasks child ON child.idempotency_key='orbit-handoff:'||ap.id
    WHERE ap.approval_type='orbit_handoff'
    ORDER BY CASE WHEN ap.status='pending' THEN 0 ELSE 1 END,
      COALESCE(ap.decided_at,requested_at) DESC,ap.id DESC LIMIT 100`,
  ).all();
  return c.json({approvals:result.results||[]});
});

api.post('/tasks/:id/handoff-proposals', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const parentTaskId=c.req.param('id');
  const body=await readJsonObject(c.req.raw);
  if(!body) return c.json({error:'INVALID_JSON'},400);
  if(typeof body.target_agent_id!=='string' || !validText(body.target_agent_id,1,128) || body.target_agent_id.trim()!==body.target_agent_id) {
    return c.json({error:'INVALID_TARGET_AGENT'},400);
  }
  const parentTask=await c.env.DB.prepare(
    'SELECT id,agent_id,task_type,status FROM tasks WHERE id=?',
  ).bind(parentTaskId).first<{id:string;agent_id:string;task_type:string;status:string}>();
  if(!parentTask) return c.json({error:'PARENT_TASK_NOT_FOUND'},404);
  if(parentTask.status!=='succeeded') return c.json({error:'PARENT_TASK_NOT_SUCCEEDED',message:'A handoff can only be proposed from a succeeded task.'},409);
  const target=await c.env.DB.prepare(
    'SELECT id,name,role,enabled,status FROM agents WHERE id=?',
  ).bind(body.target_agent_id).first<{id:string;name:string;role:string;enabled:number;status:string}>();
  if(!target) return c.json({error:'TARGET_AGENT_NOT_FOUND'},404);
  const taskType=getScheduledAgentTaskType(target.role);
  if(!taskType || taskType==='dry_run' || taskType==='orbit_queue_audit' || !isAllowedAgentTask(target.role,taskType)) {
    return c.json({error:'TARGET_ROLE_NOT_HANDOFF_ELIGIBLE'},409);
  }
  const existing=await c.env.DB.prepare(
    `SELECT id,status FROM approvals
      WHERE task_id=? AND approval_type='orbit_handoff'
        AND status IN ('pending','approved')
        AND json_extract(draft_json,'$.target_agent_id')=?
      ORDER BY CASE WHEN status='pending' THEN 0 ELSE 1 END LIMIT 1`,
  ).bind(parentTaskId,target.id).first<{id:string;status:string}>();
  if(existing) return c.json({success:true,duplicate:true,approval:{id:existing.id,status:existing.status}},200);

  const approvalId=crypto.randomUUID();
  const draft={
    version:1,
    parent_task_id:parentTask.id,
    parent_task_type:parentTask.task_type,
    parent_agent_id:parentTask.agent_id,
    target_agent_id:target.id,
    target_agent_name:target.name,
    target_role:target.role,
    task_type:taskType,
    dependency_ids:[parentTask.id],
    source:'owner_approved_orbit_handoff',
  };
  const writes=await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO approvals(id,task_id,approval_type,draft_json,status,requested_by)
       SELECT ?,?, 'orbit_handoff',?,'pending',?
       WHERE EXISTS (SELECT 1 FROM tasks WHERE id=? AND status='succeeded')
         AND EXISTS (SELECT 1 FROM agents WHERE id=? AND role=?)
         AND NOT EXISTS (SELECT 1 FROM approvals WHERE task_id=?
           AND approval_type='orbit_handoff' AND status IN ('pending','approved')
           AND json_extract(draft_json,'$.target_agent_id')=?)`,
    ).bind(approvalId,parentTaskId,JSON.stringify(draft),actor.id,parentTaskId,target.id,target.role,parentTaskId,target.id),
    c.env.DB.prepare(
      `INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json)
       SELECT ?,?,?,?,?,? WHERE changes()>0`,
    ).bind(crypto.randomUUID(),actor.id,'orbit_handoff_proposed','approval',approvalId,JSON.stringify({
      parent_task_id:parentTaskId,target_agent_id:target.id,target_role:target.role,task_type:taskType,
    })),
  ]);
  if((writes[0]?.meta?.changes??0)===0) {
    const duplicate=await c.env.DB.prepare(
      `SELECT id,status FROM approvals WHERE task_id=? AND approval_type='orbit_handoff'
        AND status IN ('pending','approved')
        AND json_extract(draft_json,'$.target_agent_id')=? LIMIT 1`,
    ).bind(parentTaskId,target.id).first<{id:string;status:string}>();
    if(duplicate) return c.json({success:true,duplicate:true,approval:{id:duplicate.id,status:duplicate.status}},200);
    return c.json({error:'HANDOFF_PROPOSAL_CONFLICT'},409);
  }
  return c.json({success:true,duplicate:false,approval:{
    id:approvalId,status:'pending',parent_task_id:parentTaskId,
    target_agent_id:target.id,target_agent_name:target.name,target_role:target.role,task_type:taskType,
  }},201);
});

api.post('/approvals/:id/decision', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const approvalId=c.req.param('id');
  const body=await readJsonObject(c.req.raw);
  if(!body) return c.json({error:'INVALID_JSON'},400);
  if(body.decision!=='approve' && body.decision!=='reject') return c.json({error:'INVALID_APPROVAL_DECISION'},400);
  const reason=body.reason===undefined?'':body.reason;
  if(typeof reason!=='string' || reason.length>500) return c.json({error:'INVALID_DECISION_REASON'},400);
  const approval=await c.env.DB.prepare(
    `SELECT id,task_id,draft_json,status FROM approvals
      WHERE id=? AND approval_type='orbit_handoff' LIMIT 1`,
  ).bind(approvalId).first<OrbitHandoffApprovalRow>();
  if(!approval) return c.json({error:'HANDOFF_APPROVAL_NOT_FOUND'},404);
  if(approval.status!=='pending') {
    const existingTask=await c.env.DB.prepare(
      'SELECT id,status FROM tasks WHERE idempotency_key=?',
    ).bind('orbit-handoff:'+approvalId).first<{id:string;status:string}>();
    return c.json({error:'APPROVAL_ALREADY_DECIDED',status:approval.status,task:existingTask||null},409);
  }
  if(body.decision==='reject') {
    const now=new Date().toISOString();
    const writes=await c.env.DB.batch([
      c.env.DB.prepare(
        `UPDATE approvals SET status='rejected',decided_by_member_id=?,decided_at=?,decision_reason=?
          WHERE id=? AND approval_type='orbit_handoff' AND status='pending'`,
      ).bind(actor.id,now,reason,approvalId),
      c.env.DB.prepare(
        `INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json)
          SELECT ?,?,?,?,?,? WHERE changes()>0`,
      ).bind(crypto.randomUUID(),actor.id,'orbit_handoff_rejected','approval',approvalId,JSON.stringify({reason})),
    ]);
    if((writes[0]?.meta?.changes??0)===0) return c.json({error:'APPROVAL_ALREADY_DECIDED'},409);
    return c.json({success:true,status:'rejected'});
  }

  let draft:Record<string,unknown>;
  try {
    const parsed=JSON.parse(approval.draft_json) as unknown;
    if(!parsed || typeof parsed!=='object' || Array.isArray(parsed)) throw new Error('invalid');
    draft=parsed as Record<string,unknown>;
  } catch {
    return c.json({error:'HANDOFF_DRAFT_INVALID'},409);
  }
  if(draft.version!==1 || draft.parent_task_id!==approval.task_id ||
    typeof draft.target_agent_id!=='string' || typeof draft.target_role!=='string' ||
    typeof draft.task_type!=='string') {
    return c.json({error:'HANDOFF_DRAFT_INVALID'},409);
  }
  const [parentTask,targetAgent,outboundPause]=await Promise.all([
    c.env.DB.prepare('SELECT status FROM tasks WHERE id=?').bind(approval.task_id).first<{status:string}>(),
    c.env.DB.prepare('SELECT id,role,enabled,status FROM agents WHERE id=?').bind(draft.target_agent_id).first<{id:string;role:string;enabled:number;status:string}>(),
    settingValue(c.env.DB,'outbound_globally_paused'),
  ]);
  if(parentTask?.status!=='succeeded') return c.json({error:'PARENT_TASK_NOT_SUCCEEDED'},409);
  const mappedTaskType=targetAgent?getScheduledAgentTaskType(targetAgent.role):null;
  if(!targetAgent || targetAgent.role!==draft.target_role || mappedTaskType!==draft.task_type ||
    !mappedTaskType || mappedTaskType==='dry_run' || mappedTaskType==='orbit_queue_audit' ||
    !isAllowedAgentTask(targetAgent.role,mappedTaskType)) {
    return c.json({error:'HANDOFF_TARGET_CHANGED'},409);
  }
  if(targetAgent.enabled!==1 || targetAgent.status!=='dry_run') {
    return c.json({error:'HANDOFF_TARGET_NOT_ENABLED',message:'Enable the target role in dry-run mode before approving this handoff.'},409);
  }
  if(outboundPause!==true) {
    return c.json({error:'OUTBOUND_MUST_REMAIN_PAUSED',message:'Handoffs can only be approved while the global outbound pause remains enabled.'},409);
  }

  const taskId=crypto.randomUUID();
  const now=new Date().toISOString();
  const idempotencyKey='orbit-handoff:'+approvalId;
  const inputJson=JSON.stringify({
    source:'owner_approved_orbit_handoff',
    approval_id:approvalId,
    depends_on:[approval.task_id],
  });
  const writes=await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT OR IGNORE INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts)
       SELECT ?,a.id,?,'queued',20,?,?,?,3
       FROM approvals ap
       JOIN tasks parent ON parent.id=ap.task_id
       JOIN agents a ON a.id=?
       WHERE ap.id=? AND ap.approval_type='orbit_handoff' AND ap.status='pending'
         AND parent.status='succeeded' AND a.role=? AND a.enabled=1 AND a.status='dry_run'
         AND EXISTS (SELECT 1 FROM workspace_settings WHERE setting_key='outbound_globally_paused' AND value_json='true')`,
    ).bind(taskId,mappedTaskType,inputJson,idempotencyKey,now,targetAgent.id,approvalId,targetAgent.role),
    c.env.DB.prepare(
      `UPDATE approvals SET status='approved',decided_by_member_id=?,decided_at=?,decision_reason=?
       WHERE id=? AND approval_type='orbit_handoff' AND status='pending'
         AND EXISTS (SELECT 1 FROM tasks WHERE idempotency_key=? AND agent_id=? AND task_type=? AND input_json=?)`,
    ).bind(actor.id,now,reason,approvalId,idempotencyKey,targetAgent.id,mappedTaskType,inputJson),
    c.env.DB.prepare(
      `INSERT INTO audit_log(id,actor_member_id,action,entity_type,entity_id,metadata_json)
       SELECT ?,?,?,?,?,? WHERE changes()>0`,
    ).bind(crypto.randomUUID(),actor.id,'orbit_handoff_approved','approval',approvalId,JSON.stringify({
      task_id:taskId,target_agent_id:targetAgent.id,target_role:targetAgent.role,task_type:mappedTaskType,
    })),
  ]);
  const [currentApproval,queuedTask]=await Promise.all([
    c.env.DB.prepare('SELECT status FROM approvals WHERE id=?').bind(approvalId).first<{status:string}>(),
    c.env.DB.prepare('SELECT id,status FROM tasks WHERE idempotency_key=?').bind(idempotencyKey).first<{id:string;status:string}>(),
  ]);
  if(currentApproval?.status!=='approved' || !queuedTask) {
    return c.json({error:'HANDOFF_NOT_READY',message:'The handoff stayed pending. Check the parent task, target dry-run status and outbound pause, then try again.'},409);
  }
  return c.json({
    success:true,status:'approved',duplicate:(writes[0]?.meta?.changes??0)===0,
    task:{id:queuedTask.id,status:queuedTask.status,task_type:mappedTaskType,agent_id:targetAgent.id},
    note:'Owner-approved internal task queued behind its succeeded parent. Global scheduler pause still controls execution; no customer message is sent.',
  });
});


api.get('/agents', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const owner = c.get('member').role === 'owner';
  const result=await c.env.DB.prepare("SELECT id,name,role,description,enabled,status,CASE WHEN ?=1 THEN timezone ELSE 'Asia/Karachi' END AS timezone,CASE WHEN ?=1 THEN schedule_json ELSE '{}' END AS schedule_json,CASE WHEN ?=1 THEN quota_json ELSE '{}' END AS quota_json FROM agents ORDER BY name").bind(owner?1:0,owner?1:0,owner?1:0).all<AgentRow>();
  return c.json({agents:result.results||[]});
});

api.patch('/agents/:id', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const id=c.req.param('id');
  const agent=await c.env.DB.prepare('SELECT * FROM agents WHERE id=?').bind(id).first<AgentRow>();
  if(!agent) return c.json({error:'AGENT_NOT_FOUND'},404);
  const body=await readJsonObject(c.req.raw);
  if(!body) return c.json({error:'INVALID_JSON'},400);
  if(body.enabled!==undefined && typeof body.enabled!=='boolean') return c.json({error:'INVALID_ENABLED_VALUE'},400);
  const enabled=body.enabled===undefined?agent.enabled===1:body.enabled;
  const timezone=body.timezone===undefined?agent.timezone:String(body.timezone);
  if(!isValidTimeZone(timezone)) return c.json({error:'INVALID_TIMEZONE'},400);
  let schedule:{wake_time:string;mode:'dry_run'}={wake_time:'09:00',mode:'dry_run'};
  try { schedule={...schedule,...JSON.parse(agent.schedule_json||'{}')}; } catch { }
  if(body.wake_time!==undefined) {
    if(typeof body.wake_time!=='string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.wake_time)) return c.json({error:'WAKE_TIME_MUST_BE_HH_MM'},400);
    schedule.wake_time=body.wake_time;
  }
  schedule.mode='dry_run';
  const status=enabled?'dry_run':'paused';
  const scheduleJson = JSON.stringify(schedule);
  const agentWrites = await c.env.DB.batch([
    c.env.DB.prepare('UPDATE agents SET enabled=?,status=?,timezone=?,schedule_json=? WHERE id=? AND enabled=? AND status=? AND timezone=? AND schedule_json=?')
      .bind(enabled?1:0,status,timezone,scheduleJson,id,agent.enabled,agent.status,agent.timezone,agent.schedule_json),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'agent_schedule_updated','agent',id,JSON.stringify({enabled,wake_time:schedule.wake_time,timezone,mode:'dry_run'})),
  ]);
  if ((agentWrites[0]?.meta?.changes ?? 0) === 0) return c.json({error:'AGENT_UPDATE_CONFLICT'},409);
  return c.json({success:true,enabled,status,timezone,schedule});
});

api.get('/tasks', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const requestedLimit=Number(c.req.query('limit')||50);
  const limit=Number.isFinite(requestedLimit)?Math.max(1,Math.min(100,Math.floor(requestedLimit))):50;
  // output_json is inspected only inside the Worker; only safe metadata and a typed summary leave this route.
  const result=await c.env.DB.prepare("SELECT t.id,t.agent_id,a.name AS agent_name,t.task_type,t.status,t.priority,t.output_json,t.run_after,t.attempts,t.max_attempts,t.last_error_code,t.completed_at FROM tasks t JOIN agents a ON a.id=t.agent_id ORDER BY CASE WHEN t.status='running' THEN 0 WHEN t.status='queued' THEN 1 ELSE 2 END, CASE WHEN t.status IN ('running','queued') THEN t.run_after END ASC, COALESCE(t.completed_at,t.run_after) DESC LIMIT ?").bind(limit).all<{id:string;agent_id:string;agent_name:string;task_type:string;status:string;priority:number;output_json:string|null;run_after:string;attempts:number;max_attempts:number;last_error_code:string|null;completed_at:string|null}>();
  const tasks=(result.results||[]).map(task=>({id:task.id,agent_id:task.agent_id,agent_name:task.agent_name,task_type:task.task_type,status:task.status,priority:task.priority,result_summary:summarizeAgentTask(task),run_after:task.run_after,attempts:task.attempts,max_attempts:task.max_attempts,completed_at:task.completed_at}));
  return c.json({tasks});
});
api.get('/scheduler/status', async (c) => {
  if (!permits(c.get('member'), ['owner','admin'])) return c.json({error:'FORBIDDEN'},403);
  const paused=await settingValue(c.env.DB,'agents_globally_paused');
  const [agents,queued,running,succeeded,failed]=await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) AS total FROM agents WHERE enabled=1').first<{total:number}>(),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM tasks WHERE status='queued'").first<{total:number}>(),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM tasks WHERE status='running'").first<{total:number}>(),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM tasks WHERE status='succeeded'").first<{total:number}>(),
    c.env.DB.prepare("SELECT COUNT(*) AS total FROM tasks WHERE status='failed'").first<{total:number}>(),
  ]);
  return c.json({globally_paused:paused!==false,enabled_agents:agents?.total||0,queued:queued?.total||0,running:running?.total||0,succeeded:succeeded?.total||0,failed:failed?.total||0,mode:'internal_only',cron_interval_minutes:15});
});

api.post('/scheduler/preview/beacon/run-once', async (c) => {
  // This execution path is deliberately unavailable on Production.
  if (c.env.APP_ENV !== 'preview') return c.json({error:'PREVIEW_ONLY'},404);
  const actor=c.get('member');
  if (actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  // Preview validation is safe only while customer-facing delivery remains hard-paused.
  if ((await settingValue(c.env.DB,'outbound_globally_paused')) !== true) {
    return c.json({error:'OUTBOUND_MUST_REMAIN_PAUSED'},409);
  }
  const agent=await c.env.DB.prepare("SELECT id,name,role,enabled,status FROM agents WHERE name='BEACON' AND role='analytics' LIMIT 1")
    .first<{id:string;name:string;role:string;enabled:number;status:string}>();
  if (!agent || agent.enabled!==1 || agent.status!=='dry_run') {
    return c.json({error:'BEACON_NOT_ENABLED_FOR_DRY_RUN'},409);
  }
  const otherEnabled=await c.env.DB.prepare("SELECT COUNT(*) AS total FROM agents WHERE enabled=1 AND id<>?")
    .bind(agent.id).first<{total:number}>();
  if ((otherEnabled?.total||0)!==0) {
    return c.json({error:'OTHER_AGENTS_ENABLED',message:'Disable every other agent before the isolated BEACON run.'},409);
  }
  if ((await settingValue(c.env.DB,'agents_globally_paused')) !== false) {
    return c.json({error:'SCHEDULER_GLOBALLY_PAUSED'},409);
  }
  const now=new Date();
  const taskId=crypto.randomUUID();
  const idempotencyKey='preview-beacon-once:'+agent.id+':'+taskId;
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES(?,?, 'beacon_snapshot','queued',1,?,?,?,1)")
      .bind(taskId,agent.id,JSON.stringify({source:'owner_preview_run_once',agent_role:'analytics',scope:'beacon_only'}),idempotencyKey,now.toISOString()),
    c.env.DB.prepare(AUDIT_INSERT)
      .bind(crypto.randomUUID(),actor.id,'preview_beacon_run_once_requested','agent',agent.id,JSON.stringify({task_id:taskId,outbound_globally_paused:true})),
  ]);
  // Restrict scheduler claims to this one agent; do not enqueue daily work in this path.
  await runScheduler(c.env,now,agent.id,taskId);
  const task=await c.env.DB.prepare('SELECT id,status,attempts,completed_at,last_error_code FROM tasks WHERE id=?')
    .bind(taskId).first<{id:string;status:string;attempts:number;completed_at:string|null;last_error_code:string|null}>();
  return c.json({success:task?.status==='succeeded',task_id:taskId,status:task?.status||'unknown',attempts:task?.attempts||0,completed_at:task?.completed_at||null,error_code:task?.last_error_code||null,outbound_messages:0,ai_calls:0});
});

api.post('/scheduler/resume', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO workspace_settings(setting_key,value_json) VALUES('agents_globally_paused','false') ON CONFLICT(setting_key) DO UPDATE SET value_json='false',updated_at=CURRENT_TIMESTAMP"),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) VALUES (?,?,? ,?,?,?)",
    ).bind(crypto.randomUUID(),actor.id,'scheduler_resumed','scheduler',null,JSON.stringify({mode:'internal_only'})),
  ]);
  const enabledAgents = await c.env.DB.prepare("SELECT COUNT(*) AS total FROM agents WHERE enabled=1 AND status='dry_run'").first<{total:number}>();
  return c.json({success:true,globally_paused:false,agents_enabled:enabledAgents?.total ?? 0});
});

api.post('/scheduler/stop-all', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO workspace_settings(setting_key,value_json) VALUES('agents_globally_paused','true') ON CONFLICT(setting_key) DO UPDATE SET value_json='true',updated_at=CURRENT_TIMESTAMP"),
    c.env.DB.prepare("UPDATE agents SET enabled=0,status='paused'"),
    c.env.DB.prepare("UPDATE tasks SET status='cancelled',claim_token=NULL,lease_until=NULL,completed_at=CURRENT_TIMESTAMP WHERE status IN ('queued','running')"),
    c.env.DB.prepare("UPDATE agent_runs SET status='cancelled',finished_at=CURRENT_TIMESTAMP,error_code='STOP_ALL',summary='Cancelled by STOP ALL.' WHERE status='running' AND task_id IN (SELECT id FROM tasks WHERE status='cancelled')"),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) VALUES (?,?,? ,?,?,?)",
    ).bind(crypto.randomUUID(),actor.id,'scheduler_stop_all','scheduler',null,JSON.stringify({paused:true})),
  ]);
  return c.json({success:true,globally_paused:true,agents_enabled:0});
});

api.post('/agents/:id/run-now', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const id=c.req.param('id');
  const agent=await c.env.DB.prepare('SELECT id,name,role,enabled,status FROM agents WHERE id=?').bind(id).first<{id:string;name:string;role:string;enabled:number;status:string}>();
  if(!agent) return c.json({error:'AGENT_NOT_FOUND'},404);
  if(agent.enabled!==1 || agent.status!=='dry_run') return c.json({error:'AGENT_NOT_ENABLED_FOR_DRY_RUN'},409);
  const taskType=getScheduledAgentTaskType(agent.role);
  if(!taskType || !isAllowedAgentTask(agent.role,taskType)) return c.json({error:'AGENT_TASK_NOT_CONFIGURED'},409);
  if((await settingValue(c.env.DB,'agents_globally_paused'))!==false) return c.json({error:'SCHEDULER_GLOBALLY_PAUSED'},409);
  const now=new Date();
  const minute=Math.floor(now.getTime()/60_000);
  const idempotencyKey='manual-'+taskType+':'+id+':'+minute;
  const taskId=crypto.randomUUID();
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT OR IGNORE INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) SELECT ?,?,?, 'queued',10,?,?,?,3 WHERE EXISTS (SELECT 1 FROM workspace_settings WHERE setting_key='agents_globally_paused' AND value_json='false') AND EXISTS (SELECT 1 FROM agents WHERE id=? AND enabled=1 AND status='dry_run')")
      .bind(taskId,id,taskType,JSON.stringify({source:'manual_run_now',agent_role:agent.role}),idempotencyKey,now.toISOString(),id),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'agent_task_queued','agent',id,JSON.stringify({task_id:taskId,idempotency_key:idempotencyKey,task_type:taskType})),
  ]);
  const task=await c.env.DB.prepare('SELECT id,status,run_after FROM tasks WHERE idempotency_key=?').bind(idempotencyKey).first<{id:string;status:string;run_after:string}>();
  if (!task) {
    // STOP ALL or an individual pause may win after the optimistic pre-check.
    // Re-read both safety controls so a rejected enqueue is reported as a conflict,
    // not as an internal server error.
    const [currentAgent,currentPause]=await Promise.all([
      c.env.DB.prepare('SELECT enabled,status FROM agents WHERE id=?').bind(id).first<{enabled:number;status:string}>(),
      settingValue(c.env.DB,'agents_globally_paused'),
    ]);
    if (currentPause!==false || currentAgent?.enabled!==1 || currentAgent.status!=='dry_run') {
      return c.json({error:'SCHEDULER_OR_AGENT_PAUSED',message:'The scheduler or agent was paused before the task could be queued.'},409);
    }
    return c.json({error:'AGENT_TASK_NOT_CREATED'},500);
  }
  if (task.status==='cancelled') return c.json({error:'SCHEDULER_OR_AGENT_PAUSED',message:'The scheduler or agent was paused before the task could be queued.'},409);
  const note=taskType==='beacon_snapshot'
    ? 'A read-only BEACON snapshot task was queued. It reads workspace metrics only; it does not call AI or contact customers.'
    : taskType==='pulse_digest'
      ? 'A read-only PULSE digest task was queued. It summarizes only the latest recorded customer-agreed follow-up dates; it sends no notifications.'
      : taskType==='closer_digest'
        ? 'A deterministic CLOSER digest task was queued from saved discovery facts only; no proposal or message is created.'
        : taskType==='relay_handover_digest'
          ? 'A read-only RELAY handover digest task was queued. It returns the latest verbatim inbound message for human review and sends no reply or notification.'
          : taskType==='signal_review_digest'
            ? 'A read-only SIGNAL review task was queued. It checks existing score calculations and evidence completeness without changing scores or CRM priorities.'
            : taskType==='studio_readiness_digest'
              ? 'A read-only STUDIO readiness scan task was queued. It checks explicit proposal requests and active packages without creating or sending a proposal.'
              : taskType==='scout_source_readiness_digest'
                ? 'A read-only SCOUT source-registry readiness task was queued. It does not fetch websites or APIs and does not add leads.'
                : taskType==='lens_evidence_digest'
                  ? 'A read-only LENS evidence audit task was queued. It checks saved source review records only; it does not fetch websites or change scores.'
                  : taskType==='echo_draft_digest'
                    ? 'An internal ECHO draft-preparation task was queued. Only open inbound conversations with active evidence-backed channel permission and no prior reply qualify. Nothing is sent.'
                    : taskType==='orbit_queue_audit'
                      ? 'A read-only ORBIT queue audit task was queued. It reports stale leases, paused queues and role mismatches without changing task state.'
                      : 'A bounded dry-run task was queued. It does not call AI, discover leads or send messages.';
  return c.json({task,note},201);
});

api.post('/tasks/:id/cancel', async (c) => {
  const actor=c.get('member');
  if(actor.role!=='owner') return c.json({error:'OWNER_REQUIRED'},403);
  const id=c.req.param('id');
  const cancelWrites=await c.env.DB.batch([
    c.env.DB.prepare("UPDATE tasks SET status='cancelled',claim_token=NULL,lease_until=NULL,completed_at=CURRENT_TIMESTAMP WHERE id=? AND status='queued'").bind(id),
    c.env.DB.prepare(
      "INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0",
    ).bind(crypto.randomUUID(),actor.id,'task_cancelled','task',id,'{}'),
  ]);
  if((cancelWrites[0]?.meta?.changes ?? 0)===0) return c.json({error:'TASK_NOT_QUEUED_OR_NOT_FOUND'},409);
  return c.json({success:true,status:'cancelled'});
});
api.all('*', (c) => c.json({ error:'NOT_FOUND', message:'API route not found.' },404));

export function withSecurityHeaders(
  response: Response,
  options: { noStore?: boolean } = {},
): Response {
  const headers = new Headers(response.headers);
  headers.set('x-content-type-options','nosniff');
  headers.set('referrer-policy','strict-origin-when-cross-origin');
  headers.set('x-frame-options','DENY');
  headers.set('permissions-policy','camera=(), microphone=(), geolocation=()');
  headers.set(
    'content-security-policy',
    "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; " +
      "script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
      "font-src 'self' data:; connect-src 'self'; frame-src 'none'",
  );
  if (options.noStore !== false) headers.set('cache-control','no-store');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}

export function withAssetSecurityHeaders(response: Response): Response {
  const isHtmlDocument = (response.headers.get('content-type') || '').toLowerCase().includes('text/html');
  return withSecurityHeaders(response, { noStore: isHtmlDocument });
}

export default {
  async scheduled(controller:{scheduledTime:number;cron:string}, env:Bindings, executionCtx:ExecutionContext):Promise<void> {
    executionCtx.waitUntil(runScheduler(env,new Date(controller.scheduledTime)));
  },
  async fetch(request: Request, env: Bindings, executionCtx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const path = url.pathname.slice(4) || '/';
      const apiRequest = new Request(new URL(path + url.search, request.url), request);
      return withSecurityHeaders(await api.fetch(apiRequest,env,executionCtx));
    }
    const assetResponse = await env.ASSETS.fetch(request);
    // Keep HTML uncached so the SPA shell updates promptly, but preserve Cloudflare's
    // cache policy for fingerprinted JS/CSS/images and other static assets.
    return withAssetSecurityHeaders(assetResponse);
  },
};