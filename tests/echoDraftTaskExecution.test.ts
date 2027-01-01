import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const echo = readFileSync(new URL('../src/shared/echo.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');

describe('ECHO permission-gated internal draft digest', () => {
  const loaderStart = worker.indexOf('async function loadEchoDraftDigest');
  const loaderEnd = worker.indexOf('async function loadLensEvidenceDigest', loaderStart);
  const loader = worker.slice(loaderStart, loaderEnd);
  const handlerStart = worker.indexOf('async function runScheduledAgentTask');
  const handlerEnd = worker.indexOf('async function runScheduler', handlerStart);
  const handler = worker.slice(handlerStart, handlerEnd);

  it('requires active evidence-backed permission for the exact channel and purpose', () => {
    expect(loader).toContain("cp.purpose=? AND cp.status='granted' AND cp.revoked_at IS NULL");
    expect(loader).toContain("(cp.expires_at IS NULL OR cp.expires_at>CURRENT_TIMESTAMP)");
    expect(loader).toContain('length(trim(cp.evidence_ref))>=8');
    expect(loader).toContain('ap.channel=li.permission_channel');
    expect(loader).toContain('ECHO_PERMISSION_PURPOSE');
  });

  it('requires a linked contact, valid channel details, open inbound conversation and no previous outbound reply', () => {
    expect(loader).toContain("m.direction='inbound' AND c.status='open'");
    expect(loader).toContain('JOIN contacts ct ON ct.id=c.contact_id');
    expect(loader).toContain("NOT EXISTS (SELECT 1 FROM messages out WHERE out.conversation_id=c.id AND out.direction='outbound')");
  });

  it('revalidates the matching CRM route before scheduled draft generation', () => {
    expect(loader).toContain('li.public_source_url');
    expect(loader).toContain('public_source_url:string|null');
    expect(loader).toContain('contactSupportsPermissionChannel({');
    expect(loader).toContain('routeAvailable');
    expect(loader).toContain('item.routeAvailable && item.fingerprint');
  });

  it('checks the workspace suppression list and withholds suppressed or un-fingerprintable candidates', () => {
    expect(loader).toContain('createContactFingerprint(');
    expect(loader).toContain('SELECT id FROM suppression_list WHERE contact_fingerprint=? AND channel=? LIMIT 1');
    expect(loader).not.toContain('SELECT contact_fingerprint,channel FROM suppression_list');
    expect(loader).toContain('suppressedCount');
    expect(loader).toContain('suppressed_count:suppressedCount');
  });

  it('maps ECHO draft preparation only to outreach role', () => {
    expect(policy).toContain("if (role === 'outreach') return 'echo_draft_digest';");
    expect(handler).toContain("task.task_type==='echo_draft_digest'");
    expect(worker).toContain("t.task_type='echo_draft_digest' AND a.role='outreach'");
  });

  it('uses deterministic internal drafts and never sends, queues or contacts a customer', () => {
    expect(loader).toContain('draft:buildEchoDraft({');
    expect(echo).toContain("status: 'internal_draft_only'");
    expect(echo).toContain('send_enabled: false');
    expect(echo).toContain('No message is sent or queued.');
    expect(handler).toContain('No message was sent or queued.');
    expect(handler).toContain('ai_calls:0');
    expect(handler).toContain('outbound_messages:0');
    expect(loader).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
  });
});

describe('ECHO uses the saved agency identity',()=>{
  it('loads the configured agency display name for manual and scheduled drafts',()=>{
    expect(worker).toContain("SELECT display_name FROM agency_profile WHERE id=1");
    expect(worker).toContain("const agencyName=agencyProfile?.display_name?.trim() || 'Brandwala Digital Studio'");
    expect(worker).toContain("business_name:agencyName");
  });
});