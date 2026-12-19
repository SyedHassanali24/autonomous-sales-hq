import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

function routeBlock(start: string, end: string): string {
  const startAt = worker.indexOf(start);
  const endAt = worker.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Could not locate route block: ${start}`);
  return worker.slice(startAt, endAt);
}

describe('team member audit atomicity', () => {
  const createMember = routeBlock("api.post('/team/members'", "api.patch('/team/members/:id'");
  const updateMember = routeBlock("api.patch('/team/members/:id'", "api.get('/agency/profile'");

  it('creates a member and audit entry in one owner-only D1 batch', () => {
    expect(createMember).toContain("if (actor.role !== 'owner')");
    expect(createMember).toContain('const memberWrites = await c.env.DB.batch([');
    expect(createMember).toContain('INSERT INTO members(id,email,display_name,role,status,invited_by_member_id)');
    expect(createMember).toContain('WHERE changes() > 0');
    expect(createMember).toContain('MEMBER_CREATE_ATOMIC_WRITE_FAILED');
  });

  it('updates role/status only against the state that was read and audits atomically', () => {
    expect(updateMember).toContain('const memberWrites = await c.env.DB.batch([');
    expect(updateMember).toContain('WHERE id=? AND role=? AND status=?');
    expect(updateMember).toContain("action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(updateMember).toContain('memberWrites[0]?.meta?.changes ?? 0');
    expect(updateMember).toContain('MEMBER_UPDATE_CONFLICT');
  });

  it('keeps owner protection and does not send invitations', () => {
    expect(updateMember).toContain('OWNER_ROLE_PROTECTED');
    expect(createMember).toContain('Add this exact email to the Cloudflare Access allow policy before the member signs in.');
    expect(createMember).not.toMatch(/sendInvite|sendEmail|sendMessage|fetch\s*\(/i);
  });
});


describe('agency profile update audit atomicity', () => {
  const agencyRouteStart = worker.indexOf("api.patch('/agency/profile'");
  const agencyRouteEnd = worker.indexOf("api.get('/services'", agencyRouteStart);
  const agencyRoute = worker.slice(agencyRouteStart, agencyRouteEnd);

  it('commits agency profile upsert and audit row in one D1 batch', () => {
    expect(agencyRoute).toContain('await c.env.DB.batch([');
    expect(agencyRoute).toContain('INSERT INTO agency_profile');
    expect(agencyRoute).toContain("identity_verified=0");
    expect(agencyRoute).toContain("VALUES (?,?,?,?,?,?)");
    expect(agencyRoute).toContain("'agency_profile_updated','agency_profile','1'");
  });
});


describe('agency legal-name capture stays unverified', () => {
  const agencyRouteStart = worker.indexOf("api.patch('/agency/profile'");
  const agencyRouteEnd = worker.indexOf("api.get('/services'", agencyRouteStart);
  const agencyRoute = worker.slice(agencyRouteStart, agencyRouteEnd);
  const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

  it('accepts an optional bounded legal name and persists it while resetting verification', () => {
    expect(agencyRoute).toContain("const legalName = typeof body.legal_name === 'string' ? body.legal_name.trim() : ''");
    expect(agencyRoute).toContain("if (legalName.length > 150)");
    expect(agencyRoute).toContain('legal_name=excluded.legal_name');
    expect(agencyRoute).toContain('legalName || null');
    expect(agencyRoute).toContain('identity_verified=0');
  });

  it('shows an empty legal-name field with an official-document warning, without inventing a value', () => {
    expect(app).toContain("legal_name:''");
    expect(app).toContain('Registered legal name (exact wording)');
    expect(app).toContain('do not guess');
    expect(app).toContain("legal_name:profileData.profile.legal_name||''");
  });
});
