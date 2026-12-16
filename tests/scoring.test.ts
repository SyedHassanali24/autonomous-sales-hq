import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leadPriority, scoreLead } from '../src/shared/scoring';

describe('lead scoring', () => {
  it('returns the weighted score', () => {
    expect(scoreLead({
      needFit: 100, businessPotential: 80, digitalGap: 70,
      contactability: 60, marketFit: 90,
    })).toBe(82);
  });

  it('rejects out-of-range values', () => {
    expect(() => scoreLead({
      needFit: 110, businessPotential: 80, digitalGap: 70,
      contactability: 60, marketFit: 90,
    })).toThrow(RangeError);
  });

  it('assigns priority bands', () => {
    expect(leadPriority(80)).toBe('high');
    expect(leadPriority(55)).toBe('medium');
    expect(leadPriority(54)).toBe('low');
  });
});

describe('SIGNAL evidence requirements', () => {
  it('accepts a complete set of evidence notes', async () => {
    const { hasCompleteLeadEvidence } = await import('../src/shared/scoring');
    expect(hasCompleteLeadEvidence({
      needFit:'Customer asked for a new website',
      businessPotential:'Three branch locations are listed',
      digitalGap:'Official site has no menu page',
      contactability:'Business contact form is published',
      marketFit:'Independent restaurant in Karachi',
    })).toBe(true);
  });

  it('rejects missing, short, or malformed evidence', async () => {
    const { hasCompleteLeadEvidence } = await import('../src/shared/scoring');
    expect(hasCompleteLeadEvidence({})).toBe(false);
    expect(hasCompleteLeadEvidence({
      needFit:'unknown', businessPotential:'adequate evidence',
      digitalGap:'adequate evidence', contactability:'adequate evidence',
      marketFit:'adequate evidence',
    })).toBe(false);
    expect(hasCompleteLeadEvidence(null)).toBe(false);
  });
});


describe('SIGNAL scoring write atomicity', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const start = worker.indexOf("api.post('/crm/businesses/:id/score'");
  const end = worker.indexOf("api.post('/crm/contacts/:id/permissions'", start);
  const scoreRoute = worker.slice(start, end);

  it('writes the score, business priority, lead event and audit row in one batch', () => {
    expect(scoreRoute).toContain('const scoreWrites = await c.env.DB.batch([');
    expect(scoreRoute).toContain('INSERT INTO lead_scores(id,business_id,score,priority,factors_json,explanation) SELECT ?,id,?,?,?,? FROM businesses WHERE id=?');
    expect(scoreRoute).toContain('UPDATE businesses SET priority=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND changes() > 0');
    expect(scoreRoute).toContain("'lead_scored',? WHERE changes() > 0");
    expect(scoreRoute).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
  });

  it('returns without claiming success if the business disappears before the atomic insert', () => {
    expect(scoreRoute).toContain('scoreWrites[0]?.meta?.changes ?? 0');
    expect(scoreRoute).toContain("error:'BUSINESS_NOT_FOUND'");
    expect(scoreRoute).not.toContain('await audit(c.env.DB,actor,\'lead_scored\'');
  });
});
