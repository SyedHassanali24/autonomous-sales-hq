import { describe, expect, it } from 'vitest';
import { validateFieldVisitInput } from '../src/shared/fieldVisitLog';

const valid = {
  visit_date: '2026-12-22',
  outcome: 'owner_unavailable',
  notes: 'Visited during the stated business hours; owner was not available.',
  next_step: 'Return another day; no contact permission recorded.',
};

describe('field visit log validation', () => {
  it('accepts a bounded factual visit outcome without any consent field', () => {
    expect(validateFieldVisitInput(valid, '2026-12-22')).toEqual({
      visit_date: valid.visit_date,
      outcome: 'owner_unavailable',
      notes: valid.notes,
      next_step: valid.next_step,
    });
  });

  it('trims optional notes and rejects future, malformed or impossible dates', () => {
    expect(validateFieldVisitInput({ ...valid, notes: '  brief note  ' }, '2026-12-22')?.notes).toBe('brief note');
    expect(validateFieldVisitInput({ ...valid, visit_date: '2026-12-23' }, '2026-12-22')).toBeNull();
    expect(validateFieldVisitInput({ ...valid, visit_date: '2026-02-30' }, '2026-12-22')).toBeNull();
  });

  it('rejects unknown outcomes and out-of-range text', () => {
    expect(validateFieldVisitInput({ ...valid, outcome: 'interested' }, '2026-12-22')).toBeNull();
    expect(validateFieldVisitInput({ ...valid, notes: 'x'.repeat(1201) }, '2026-12-22')).toBeNull();
    expect(validateFieldVisitInput({ ...valid, next_step: 'ok' }, '2026-12-22')).toBeNull();
  });

  it('does not accept unexpected contact permission or sales-state fields', () => {
    const result = validateFieldVisitInput({
      ...valid,
      contact_permission_granted: true,
      proposal_requested: true,
      score: 100,
    }, '2026-12-22');
    expect(result).toEqual({
      visit_date: valid.visit_date,
      outcome: 'owner_unavailable',
      notes: valid.notes,
      next_step: valid.next_step,
    });
    expect(Object.keys(result||{}).sort()).toEqual(['next_step','notes','outcome','visit_date']);
  });
});
