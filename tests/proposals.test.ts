import { describe, expect, it } from 'vitest';
import { validateProposalApprovalNote, validateProposalInput } from '../src/shared/proposals';

const validProposal = {
  discovery_record_id: 'discovery-00000001',
  service_package_id: 'package-00000001',
  proposal_title: 'Restaurant website and menu proposal',
  valid_until: '2027-01-05',
  payment_terms: '50% kickoff and 50% before final handover.',
  tax_treatment_note: 'Tax treatment pending SRB classification; confirm before customer issue.',
  scope_items: ['Responsive website up to four pages', 'Mobile digital menu'],
  exclusions: ['Online payment gateway', 'POS integration'],
  assumptions: ['Customer supplies approved photos and menu prices'],
};

describe('owner-reviewed proposal validation', () => {
  it('accepts a complete proposal draft snapshot', () => {
    expect(validateProposalInput(validProposal)).toEqual(validProposal);
  });

  it('rejects a malformed expiry date', () => {
    expect(validateProposalInput({ ...validProposal, valid_until: '2027-02-30' })).toBeNull();
  });

  it('requires a customer discovery and active package reference', () => {
    expect(validateProposalInput({ ...validProposal, discovery_record_id: '' })).toBeNull();
    expect(validateProposalInput({ ...validProposal, service_package_id: '' })).toBeNull();
  });

  it('rejects duplicate or oversized scope entries', () => {
    expect(validateProposalInput({ ...validProposal, scope_items: ['Menu item', 'Menu item'] })).toBeNull();
    expect(validateProposalInput({ ...validProposal, scope_items: Array(21).fill('Feature') })).toBeNull();
  });

  it('requires explicit exclusions and payment terms', () => {
    expect(validateProposalInput({ ...validProposal, exclusions: [] })).toBeNull();
    expect(validateProposalInput({ ...validProposal, payment_terms: '' })).toBeNull();
  });

  it('requires a meaningful internal approval note', () => {
    expect(validateProposalApprovalNote('Looks good')).toBe('Looks good');
    expect(validateProposalApprovalNote('ok')).toBeNull();
  });
});
