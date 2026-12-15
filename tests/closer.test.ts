import { describe, expect, it } from 'vitest';
import { buildCloserSummary, type CloserDiscovery } from '../src/shared/closer';

const base: CloserDiscovery = {
  interaction_date: '2026-12-15', decision_maker_status: 'confirmed', interest_level: 'high',
  confirmed_need: 'Customer requested a restaurant website refresh', requested_scope: 'Website and menu',
  timeline: 'Next month', budget_context: '', proposal_requested: 1,
  proposal_request_evidence: 'Customer explicitly asked for a written proposal',
  next_step: 'Share draft scope for owner review', follow_up_on: '2026-12-18',
};

describe('CLOSER discovery summary', () => {
  it('uses only recorded facts and marks missing budget without inventing one', () => {
    const result = buildCloserSummary(base);
    expect(result.qualification).toBe('discovery_recorded');
    expect(result.recorded_facts.confirmed_need).toBe(base.confirmed_need);
    expect(result.recorded_facts.budget_context).toBe('');
    expect(result.suggestions.some(x => x.includes('Budget was not provided'))).toBe(true);
    expect(result.limitations.join(' ')).toContain('No need, budget, urgency');
  });

  it('does not treat an unknown decision-maker as proposal-ready', () => {
    const result = buildCloserSummary({ ...base, decision_maker_status: 'unknown' });
    expect(result.qualification).toBe('needs_clarification');
    expect(result.suggestions.some(x => x.includes('Confirm whether the contact is the decision-maker'))).toBe(true);
  });

  it('respects recorded lack of interest even if a proposal request flag exists', () => {
    const result = buildCloserSummary({ ...base, interest_level: 'not_interested' });
    expect(result.qualification).toBe('not_qualified');
    expect(result.suggestions.some(x => x.includes('Respect the recorded lack of interest'))).toBe(true);
  });

  it('does not imply a proposal was requested when the record says no', () => {
    const result = buildCloserSummary({ ...base, proposal_requested: 0, proposal_request_evidence: '' });
    expect(result.recorded_facts.proposal_requested).toBe(false);
    expect(result.suggestions.some(x => x.includes('No proposal request is recorded'))).toBe(true);
  });
});
