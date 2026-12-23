import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateProposalInput } from '../src/shared/proposals';

const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

describe('Proposal desk form boundaries', () => {
  it('uses the shared proposal validator before sending the draft to the Worker', () => {
    expect(app).toContain("import { validateProposalInput } from '../shared/proposals';");
    expect(app).toContain('const validated=validateProposalInput(candidate)');
    expect(app).toContain("body:JSON.stringify(validated)");
    expect(app).toContain('if(!validated)');
  });

  it('provides direct navigation from each proposal blocker without changing approval state', () => {
    expect(app).toContain("onClick={()=>setSection('Settings')}>Open agency profile settings");
    expect(app).toContain("onClick={()=>setSection('Leads & CRM')}>Open Leads &amp; CRM");
    expect(app).toContain("onClick={()=>setSection('Services')}>Open Services");
  });

  it('sets date input minimum to the current Karachi date', () => {
    expect(app).toContain('Valid until (optional)<input type="date" min={karachiToday()}');
  });

  it('aligns all proposal list textareas with shared per-item and count limits', () => {
    expect(app).toContain('Included deliverables (up to 20 items, 2–240 characters each)<textarea required rows={4} maxLength={4819}');
    expect(app).toContain('Exclusions (up to 30 items, 2–240 characters each)<textarea required rows={3} maxLength={7229}');
    expect(app).toContain('Assumptions (up to 20 items, 2–240 characters each)<textarea rows={3} maxLength={4819}');
  });

  it('shows useful validation guidance and keeps the draft explicitly internal', () => {
    expect(app).toContain('20 scope, 30 exclusions, 20 assumptions; 2–240 characters per item');
    expect(app).toContain('Internal proposal draft saved. It has not been approved or sent to the customer.');
  });

  it('gates proposal creation and internal approval on the Owner agency identity attestation', () => {
    expect(app).toContain('agencyProfile?.identity_verified!==1||!agencyProfile?.legal_name?.trim()');
    expect(app).toContain('WAITING FOR AGENCY IDENTITY ATTESTATION');
    expect(app).toContain('Settings → Agency profile');
    expect(app).toContain('disabled={loading||agencyProfile?.identity_verified!==1||!agencyProfile?.legal_name?.trim()||!proposalTaxEvidenceReviewed[item.id]');
  });
});

describe('shared proposal list validation boundaries', () => {
  const valid = {
    discovery_record_id: 'discovery-00000001',
    service_package_id: 'package-00000001',
    proposal_title: 'Website project proposal',
    valid_until: '',
    payment_terms: '50% at kickoff and 50% at handover.',
    tax_treatment_note: 'Tax treatment pending professional review before issue.',
    scope_items: Array.from({length:20},(_,i)=>'Scope item '+i+' '.repeat(220)),
    exclusions: Array.from({length:30},(_,i)=>'Excluded item '+i+' '.repeat(220)),
    assumptions: Array.from({length:20},(_,i)=>'Assumption '+i+' '.repeat(220)),
  };

  it('accepts the maximum supported counts when every item is within 240 characters', () => {
    const result = validateProposalInput(valid);
    expect(result).not.toBeNull();
    expect(result?.scope_items).toHaveLength(20);
    expect(result?.exclusions).toHaveLength(30);
    expect(result?.assumptions).toHaveLength(20);
  });

  it('rejects an overlong individual item and duplicate normalized entries', () => {
    expect(validateProposalInput({...valid,scope_items:['X'.repeat(241)]})).toBeNull();
    expect(validateProposalInput({...valid,exclusions:['Same exclusion','Same exclusion']})).toBeNull();
    expect(validateProposalInput({...valid,assumptions:['  Repeat note  ','Repeat note']})).toBeNull();
  });
});
