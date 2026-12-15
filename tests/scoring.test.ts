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
