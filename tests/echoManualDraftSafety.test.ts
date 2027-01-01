import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

function routeBlock(start: string, end: string): string {
  const startAt = worker.indexOf(start);
  const endAt = worker.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Could not locate route block: ${start}`);
  return worker.slice(startAt, endAt);
}

const manualDraftRoute = routeBlock(
  "api.get('/crm/messages/:messageId/echo-draft'",
  "api.get('/crm/conversations'",
);
const scheduledDigest = routeBlock(
  'async function loadEchoDraftDigest',
  'async function loadLensEvidenceDigest',
);

describe('manual ECHO draft eligibility', () => {
  it('requires an open conversation, matching the scheduled digest policy', () => {
    expect(manualDraftRoute).toContain("c.status AS conversation_status");
    expect(manualDraftRoute).toContain("message.conversation_status !== 'open'");
    expect(scheduledDigest).toContain("m.direction='inbound' AND c.status='open'");
  });

  it('rejects a contact linked to a different business than the conversation', () => {
    expect(manualDraftRoute).toContain('ct.business_id=c.business_id');
    expect(manualDraftRoute).toContain('ct.id AS linked_contact_id');
    expect(manualDraftRoute).toContain("!message.linked_contact_id");
    expect(manualDraftRoute).toContain('CONTACT_BUSINESS_MISMATCH');
  });

  it('rejects an older inbound message when a newer inbound message exists', () => {
    expect(manualDraftRoute).toContain(
      "SELECT id FROM messages WHERE conversation_id=? AND direction='inbound' ORDER BY created_at DESC,id DESC LIMIT 1",
    );
    expect(manualDraftRoute).toContain("latestInbound?.id !== message.message_id");
    expect(scheduledDigest).toContain(
      "ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY m.created_at DESC,m.id DESC) AS message_rank",
    );
  });

  it('still requires an exact-channel, active, unexpired response permission', () => {
    expect(manualDraftRoute).toContain("status='granted' AND revoked_at IS NULL");
    expect(manualDraftRoute).toContain("(expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)");
    expect(manualDraftRoute).toContain('permissionChannel,ECHO_PERMISSION_PURPOSE');
    expect(manualDraftRoute).toContain('EXPLICIT_RESPONSE_PERMISSION_REQUIRED');
  });

  it('checks exact-channel workspace suppression before preparing a manual draft', () => {
    expect(manualDraftRoute).toContain('createContactFingerprint(');
    expect(manualDraftRoute).toContain('FROM suppression_list WHERE contact_fingerprint=? AND channel=?');
    expect(manualDraftRoute).toContain('CONTACT_CHANNEL_SUPPRESSED');
    expect(manualDraftRoute).toContain('CONTACT_FINGERPRINT_UNAVAILABLE');
  });

  it('revalidates the exact channel route before preparing a manual draft', () => {
    expect(manualDraftRoute).toContain('contactSupportsPermissionChannel({');
    expect(manualDraftRoute).toContain('CONTACT_CHANNEL_ROUTE_INVALID');
    expect(manualDraftRoute).toContain('public_source_url:message.public_source_url');
  });

  it('keeps manual draft preparation read-only and never sends or queues a message', () => {
    expect(manualDraftRoute).toContain('draft });');
    expect(manualDraftRoute).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
    expect(manualDraftRoute).not.toMatch(/sendEmail|sendMessage|messages\.create/i);
    expect(manualDraftRoute).toContain('buildEchoDraft(');
  });
});
