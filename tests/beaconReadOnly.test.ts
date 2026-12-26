import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const beacon = readFileSync(new URL('../src/shared/beacon.ts', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

function routeBlock(start: string, end: string): string {
  const startAt = worker.indexOf(start);
  const endAt = worker.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Could not locate route block: ${start}`);
  return worker.slice(startAt, endAt);
}

describe('BEACON read-only workspace report', () => {
  const reportRoute = routeBlock(
    "api.get('/agents/beacon/report'",
    "api.get('/agents/orbit/report'",
  );

  it('restricts the report to authenticated Owner/Admin roles and delegates only to the read-only report builder', () => {
    expect(reportRoute).toContain("permits(member,['owner','admin'])");
    expect(reportRoute).toContain("return c.json({error:'FORBIDDEN'},403)");
    expect(reportRoute).toContain('buildBeaconReport(c.env.DB)');
    expect(reportRoute).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
  });

  it('uses database reads only and never mutates workspace records', () => {
    expect(beacon).toContain("mode:'read_only'");
    expect(beacon).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
    expect(beacon).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|REPLACE)\s+(?:INTO\s+)?/i);
  });

  it('counts verified revenue only from owner-verified Won deals', () => {
    expect(beacon).toContain("status='won' AND verification_status='verified'");
    expect(beacon).toContain('verified_revenue');
    expect(beacon).toContain('generated_at:generatedAt');
  });
});

describe('BEACON first-sale readiness remains factual and read-only', () => {
  it('reports legal identity only as verified when both owner flag and legal name exist', () => {
    expect(beacon).toContain("SELECT legal_name,identity_verified FROM agency_profile WHERE id=1");
    expect(beacon).toContain("legal_identity_verified:agencyProfile?.identity_verified===1 && !!agencyProfile?.legal_name?.trim()");
    expect(beacon).toContain("legal_name_present:!!agencyProfile?.legal_name?.trim()");
  });

  it('reports distinct setup gates and sales milestones from database counts', () => {
    expect(beacon).toContain("SELECT COUNT(*) AS total FROM discovery_records WHERE decision_maker_status='confirmed'");
    expect(beacon).toContain("SELECT COUNT(*) AS total FROM proposals");
    expect(beacon).toContain("status IN ('pending_payment','won') AND customer_acceptance_ref IS NOT NULL");
    expect(beacon).toContain('verified_paid_deals:verifiedRevenue.results?.reduce');
  });

  it('keeps the Analytics screen read-only, with no task or outbound controls', () => {
    const analyticsStart = app.indexOf("section==='Analytics'");
    const agentsStart = app.indexOf("section==='AI Agents'", analyticsStart);
    const analytics = app.slice(analyticsStart, agentsStart);
    expect(analytics).toContain('BEACON · Read-only reporting');
    expect(analytics).toContain('No AI calls, task creation, external research or customer contact.');
    expect(analytics).toContain('Refresh report');
    expect(analytics).not.toMatch(/run-now|scheduler\/resume|send-message|fetch\s*\(/i);
    expect(analytics).toContain('FIRST-SALE READINESS');
    expect(analytics).toContain('Owner evidence attestation recorded');
    expect(analytics).toContain('not third-party certification');
    expect(analytics).toContain("'OWNER ATTESTED'");
    expect(analytics).toContain('CONFIRMED DISCOVERIES');
    expect(analytics).toContain('PROPOSALS CREATED');
    expect(analytics).toContain('ACCEPTED PROJECTS');
    expect(analytics).toContain('VERIFIED PAID DEALS');
    expect(analytics).toContain('A proposal is not customer acceptance.');
    expect(analytics).toContain('only a deal with independently owner-verified cleared payment counts as a sale.');
  });
});
