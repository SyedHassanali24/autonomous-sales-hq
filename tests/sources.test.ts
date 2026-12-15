import { describe, expect, it } from 'vitest';
import { canAutomateSource, validateSourceApproval } from '../src/shared/sources';

describe('approved source automation gate', () => {
  it('allows only an approved documented API with HTTPS terms', () => {
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'approved',automationAllowed:true,
      termsUrl:'https://example.org/terms',
    })).toBe(true);
  });

  it('blocks manual research and unreviewed sources', () => {
    expect(canAutomateSource({
      accessMethod:'manual_research',status:'approved',automationAllowed:true,
      termsUrl:'https://example.org/terms',
    })).toBe(false);
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'under_review',automationAllowed:true,
      termsUrl:'https://example.org/terms',
    })).toBe(false);
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'approved',automationAllowed:true,
      termsUrl:'http://example.org/terms',
    })).toBe(false);
  });
});

describe('source registry owner review gate', () => {
  const base = {
    status:'approved' as const,
    accessMethod:'manual_research' as const,
    automationAllowed:false,
    termsUrl:null,
  };

  it('rejects generic or missing approval notes', () => {
    expect(validateSourceApproval({...base,reviewNotes:'Reviewed by owner.'})).toEqual({
      ok:false,error:'SOURCE_APPROVAL_REQUIRES_EVIDENCE_NOTE',
    });
    expect(validateSourceApproval({...base,reviewNotes:null})).toEqual({
      ok:false,error:'SOURCE_REVIEW_NOTE_REQUIRED',
    });
  });

  it('accepts a substantive manual-use review note without enabling automation', () => {
    expect(validateSourceApproval({
      ...base,
      reviewNotes:'Checked the publisher terms and confirmed manual reference use only; no automated extraction or marketing permission.',
    })).toMatchObject({ok:true});
  });

  it('requires a documented API and HTTPS terms before automation', () => {
    expect(validateSourceApproval({
      status:'approved',reviewNotes:'Reviewed API documentation and terms; permitted endpoints and usage limits are recorded.',
      accessMethod:'manual_research',automationAllowed:true,termsUrl:'https://example.org/terms',
    })).toEqual({ok:false,error:'AUTOMATION_REQUIRES_APPROVED_DOCUMENTED_API_AND_HTTPS_TERMS'});
  });

  it('requires a review note when a source is blocked or returned to review', () => {
    expect(validateSourceApproval({
      ...base,status:'blocked',reviewNotes:'Terms prohibit commercial reuse.',
    })).toMatchObject({ok:true});
    expect(validateSourceApproval({
      ...base,status:'under_review',reviewNotes:'Need to verify source terms.',
    })).toMatchObject({ok:true});
  });
});
