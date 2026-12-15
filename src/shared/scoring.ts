import type { LeadSignals } from './domain';

export function scoreLead(signals: LeadSignals): number {
  const entries = Object.entries(signals) as [keyof LeadSignals, number][];
  if (entries.some(([, value]) => !Number.isFinite(value) || value < 0 || value > 100)) {
    throw new RangeError('Lead signals must be finite values from 0 to 100.');
  }
  return Math.round(
    signals.needFit * 0.30 +
    signals.businessPotential * 0.25 +
    signals.digitalGap * 0.20 +
    signals.contactability * 0.15 +
    signals.marketFit * 0.10
  );
}

export function leadPriority(score: number): 'high' | 'medium' | 'low' {
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    throw new RangeError('Lead score must be from 0 to 100.');
  }
  if (score >= 80) return 'high';
  if (score >= 55) return 'medium';
  return 'low';
}

export type LeadEvidence = Record<keyof LeadSignals, string>;

export function hasCompleteLeadEvidence(value: unknown): value is LeadEvidence {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const fields: (keyof LeadSignals)[] = [
    'needFit', 'businessPotential', 'digitalGap', 'contactability', 'marketFit',
  ];
  const evidence = value as Record<string, unknown>;
  return fields.every((field) =>
    typeof evidence[field] === 'string' &&
    evidence[field].trim().length >= 8 &&
    evidence[field].trim().length <= 1000
  );
}
