import { describe, expect, it } from 'vitest';
import { leadPriority, scoreLead } from '../src/shared/scoring';

describe('lead scoring', () => {
  it('returns the weighted score', () => {
    expect(scoreLead({
      needFit: 100, businessPotential: 80, digitalGap: 70,
      contactability: 60, marketFit: 90,
    })).toBe(83);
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