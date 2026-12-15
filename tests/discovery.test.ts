import { describe, expect, it } from 'vitest';
import { validateDiscoveryInput } from '../src/shared/discovery';

const validInput = {
  interaction_date: '2026-12-15',
  interaction_type: 'in_person',
  decision_maker_status: 'confirmed',
  interest_level: 'medium',
  existing_digital_setup: 'Instagram page; no official website confirmed.',
  confirmed_need: 'Manager says menu prices are often out of date online.',
  requested_scope: 'Mobile-friendly menu and location page.',
  timeline: 'Within one month',
  budget_context: 'Not discussed',
  proposal_requested: true,
  proposal_request_evidence: 'Manager verbally asked for a written proposal during the meeting.',
  next_step: 'Prepare a scope draft after verifying the menu and branch details.',
  follow_up_on: '2026-12-18',
};

describe('customer discovery validation', () => {
  it('accepts a complete, factual discovery record', () => {
    expect(validateDiscoveryInput(validInput)).toEqual(validInput);
  });

  it('rejects an invalid calendar date and unsupported interaction type', () => {
    expect(validateDiscoveryInput({ ...validInput, interaction_date: '2026-02-30' })).toBeNull();
    expect(validateDiscoveryInput({ ...validInput, interaction_type: 'cold_email' })).toBeNull();
  });

  it('requires a meaningful confirmed need and next step', () => {
    expect(validateDiscoveryInput({ ...validInput, confirmed_need: 'no' })).toBeNull();
    expect(validateDiscoveryInput({ ...validInput, next_step: '' })).toBeNull();
  });

  it('requires evidence when the customer explicitly requested a proposal', () => {
    expect(validateDiscoveryInput({ ...validInput, proposal_request_evidence: '' })).toBeNull();
  });

  it('does not require proposal evidence when no proposal was requested', () => {
    const input = { ...validInput, proposal_requested: false, proposal_request_evidence: '' };
    expect(validateDiscoveryInput(input)).toEqual(input);
  });

  it('rejects oversized notes and malformed follow-up dates', () => {
    expect(validateDiscoveryInput({ ...validInput, budget_context: 'x'.repeat(251) })).toBeNull();
    expect(validateDiscoveryInput({ ...validInput, follow_up_on: 'next week' })).toBeNull();
  });
});
