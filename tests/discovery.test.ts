import { readFileSync } from 'node:fs';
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

describe('customer discovery and field visit remain distinct records', () => {
  const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

  it('labels the discovery form for completed customer conversations only', () => {
    expect(app).toContain('Record a completed customer conversation');
    expect(app).not.toContain('Record a completed conversation or visit');
    expect(app).toContain('A visit attempt, an unavailable owner or a request to return belongs in Field visit history and is not customer discovery.');
  });

  it('keeps completed-visit logging separate from discovery capture', () => {
    expect(app).toContain('Log a real visit attempt or its outcome.');
    expect(app).toContain('A completed conversation is not automatically a customer discovery record.');
    expect(app).toContain('This saves only a visit outcome and audit record.');
    expect(app).toContain('Record customer-confirmed needs in Customer discovery');
  });
});

describe('customer discovery validation', () => {
  it('accepts a complete, factual discovery record', () => {
    expect(validateDiscoveryInput(validInput)).toEqual(validInput);
  });

  it('rejects an invalid calendar date and unsupported interaction type', () => {
    expect(validateDiscoveryInput({ ...validInput, interaction_date: '2026-02-30' })).toBeNull();
    expect(validateDiscoveryInput({ ...validInput, interaction_type: 'cold_email' })).toBeNull();
  });

  it('rejects future interaction dates using the supplied Karachi date', () => {
    expect(validateDiscoveryInput({ ...validInput, interaction_date: '2026-12-18' }, '2026-12-17')).toBeNull();
    expect(validateDiscoveryInput({ ...validInput, interaction_date: '2026-12-17', follow_up_on: '2026-12-17' }, '2026-12-17')).toEqual({ ...validInput, interaction_date: '2026-12-17', follow_up_on: '2026-12-17' });
  });

  it('rejects a follow-up date earlier than the recorded interaction', () => {
    expect(validateDiscoveryInput({ ...validInput, follow_up_on: '2026-12-14' }, '2026-12-17')).toBeNull();
    expect(validateDiscoveryInput({ ...validInput, follow_up_on: '2026-12-15' }, '2026-12-17')).toEqual({ ...validInput, follow_up_on: '2026-12-15' });
  });

  it('requires a meaningful confirmed need and next step', () => {
    expect(validateDiscoveryInput({ ...validInput, confirmed_need: 'no' })).toBeNull();
    expect(validateDiscoveryInput({ ...validInput, next_step: '' })).toBeNull();
  });

  it('requires evidence when the customer explicitly requested a proposal', () => {
    expect(validateDiscoveryInput({ ...validInput, proposal_request_evidence: '' })).toBeNull();
  });

  it('requires a confirmed decision-maker before recording an explicit proposal request', () => {
    expect(validateDiscoveryInput({ ...validInput, decision_maker_status: 'unknown' })).toBeNull();
    expect(validateDiscoveryInput({ ...validInput, decision_maker_status: 'not_decision_maker' })).toBeNull();
    expect(validateDiscoveryInput({ ...validInput, decision_maker_status: 'confirmed' })).not.toBeNull();
  });

  it('allows an unconfirmed or non-decision-maker interaction when no proposal request is recorded', () => {
    expect(validateDiscoveryInput({ ...validInput, decision_maker_status: 'unknown', proposal_requested: false, proposal_request_evidence: '' })).not.toBeNull();
    expect(validateDiscoveryInput({ ...validInput, decision_maker_status: 'not_decision_maker', proposal_requested: false, proposal_request_evidence: '' })).not.toBeNull();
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


describe('customer discovery audit atomicity', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');
  const start = worker.indexOf("api.post('/crm/businesses/:id/discoveries'");
  const end = worker.indexOf("api.patch('/crm/businesses/:id'", start);
  const discoveryRoute = worker.slice(start, end);

  it('uses shared API validation before saving discovery and gates proposal request to confirmed decision-makers', () => {
    expect(app).toContain("import { validateDiscoveryInput } from '../shared/discovery';");
    expect(app).toContain('const validated=validateDiscoveryInput(discoveryForm)');
    expect(app).toContain('body:JSON.stringify(validated)');
    expect(app).toContain("disabled={discoveryForm.decision_maker_status!=='confirmed'}");
    expect(app).toContain('proposal_requested:e.target.value===\'confirmed\'?discoveryForm.proposal_requested:false');
    expect(app).toContain('Confirm the representative is the decision-maker before recording a proposal request.');
  });

  it('constrains discovery date inputs in Karachi time', () => {
    expect(app).toContain('max={discoveryToday}');
    expect(app).toContain('min={discoveryForm.interaction_date||undefined}');
  });

  it('writes the discovery record, event and audit entry in one conditional D1 batch', () => {
    expect(discoveryRoute).toContain('const discoveryWrites = await c.env.DB.batch([');
    expect(discoveryRoute).toContain('INSERT INTO discovery_records');
    expect(discoveryRoute).toContain('FROM businesses WHERE id=?');
    expect(discoveryRoute).toContain("'customer_discovery_recorded',? WHERE changes() > 0");
    expect(discoveryRoute).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(discoveryRoute).toContain('discoveryWrites[0]?.meta?.changes ?? 0');
  });

  it('does not report a saved discovery when the business no longer exists', () => {
    expect(discoveryRoute).toContain("error:'BUSINESS_NOT_FOUND'");
    expect(discoveryRoute).not.toContain('.run()');
    expect(discoveryRoute).not.toContain('await audit(c.env.DB');
  });
});
