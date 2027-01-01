import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

function routeBlock(start: string, end: string): string {
  const startAt = worker.indexOf(start);
  const endAt = worker.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Could not locate route block: ${start}`);
  return worker.slice(startAt, endAt);
}

describe('contact permission evidence audit atomicity', () => {
  const grantRoute = routeBlock(
    "api.post('/crm/contacts/:id/permissions'",
    "api.patch('/crm/contacts/:id/permissions/:permissionId/withdraw'",
  );
  const withdrawRoute = routeBlock(
    "api.patch('/crm/contacts/:id/permissions/:permissionId/withdraw'",
    "api.get('/compliance/sources'",
  );

  it('requires an owner actor and an explicit attestation on the server route', () => {
    expect(grantRoute).toContain("if (actor.role !== 'owner') return c.json({ error: 'OWNER_REQUIRED' }, 403);");
    expect(grantRoute).toContain('if (!hasOwnerVerifiedPermissionAttestation(body))');
  });

  it('does not allow a new permission record to bypass an active exact-channel suppression', () => {
    expect(grantRoute).toContain('createContactFingerprint({');
    expect(grantRoute).toContain('FROM suppression_list WHERE contact_fingerprint=? AND channel=? LIMIT 1');
    expect(grantRoute).toContain('CONTACT_CHANNEL_SUPPRESSED');
    expect(grantRoute.indexOf('CONTACT_CHANNEL_SUPPRESSED')).toBeLessThan(grantRoute.indexOf('DB.batch(['));
    expect(grantRoute).toContain('AND NOT EXISTS (SELECT 1 FROM suppression_list WHERE contact_fingerprint=? AND channel=?)');
    expect(grantRoute).toContain('suppressionAfterConflict');
  });

  it('commits a permission grant, lead event and audit row in one D1 batch', () => {
    expect(grantRoute).toMatch(
      /DB\.batch\(\[[\s\S]*INSERT INTO contact_permissions[\s\S]*WHERE NOT EXISTS[\s\S]*INSERT INTO lead_events[\s\S]*WHERE changes\(\) > 0[\s\S]*INSERT INTO audit_log[\s\S]*WHERE changes\(\) > 0/,
    );
    expect(grantRoute).toContain('owner_attested_explicit_permission:true');
    expect(grantRoute).not.toContain('await audit(c.env.DB,actor,\'contact_permission_recorded\'');
  });

  it('commits withdrawal state and both audit rows in one D1 batch', () => {
    expect(withdrawRoute).toMatch(
      /DB\.batch\(\[[\s\S]*UPDATE contact_permissions[\s\S]*INSERT INTO lead_events[\s\S]*WHERE changes\(\) > 0[\s\S]*INSERT INTO audit_log[\s\S]*WHERE changes\(\) > 0/,
    );
    expect(withdrawRoute).toContain('PERMISSION_ALREADY_WITHDRAWN');
    expect(withdrawRoute).not.toContain('await audit(c.env.DB,actor,\'contact_permission_withdrawn\'');
  });
});


describe('contact creation audit atomicity', () => {
  const contactRoute = routeBlock(
    "api.post('/crm/businesses/:id/contacts'",
    "api.post('/crm/businesses/:id/sources'",
  );

  it('creates the contact, lead event and audit entry in one conditional D1 batch', () => {
    expect(contactRoute).toContain('contactWrites = await c.env.DB.batch([');
    expect(contactRoute).toContain('INSERT INTO contacts(id,business_id,display_name,role_title,business_email,business_phone,public_source_url) SELECT ?,id,?,?,?,?,? FROM businesses WHERE id=?');
    expect(contactRoute).toContain("'contact_added',? WHERE changes() > 0");
    expect(contactRoute).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(contactRoute).toContain('contact_permission:\'unknown\'');
  });

  it('never infers permission from adding a contact record', () => {
    expect(contactRoute).toContain("contact_permission:'unknown'");
    expect(contactRoute).toContain('if ((contactWrites[0]?.meta?.changes ?? 0) === 0)');
  });
});
