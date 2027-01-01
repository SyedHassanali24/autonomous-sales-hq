import { describe, expect, it } from 'vitest';
import { buildStudioReadinessDigest, type StudioProposalRequest, type StudioActivePackage } from '../src/shared/studio';

const request:StudioProposalRequest={
  discovery_record_id:'discovery-123',
  business_id:'business-123',
  business_name:'Cafe Example',
  interaction_date:'2026-12-16',
  confirmed_need:'Needs a menu website',
  requested_scope:'Menu website and contact form',
  proposal_request_evidence:'Owner explicitly asked for proposal',
  timeline:'Next month',
  budget_context:'',
};
const activePackage:StudioActivePackage={
  service_package_id:'package-123',
  service_id:'service-123',
  name:'Restaurant Starter',
  description:'Starter website package',
  service_name:'Website Development',
  currency:'PKR',
  price_minor:4500000,
  delivery_days_min:10,
  delivery_days_max:14,
};

describe('STUDIO read-only proposal readiness digest',()=>{
  it('marks only explicitly evidenced requests with confirmed need, scope and an active package as owner-review candidates',()=>{
    const report=buildStudioReadinessDigest([request],[activePackage],'2026-12-16T10:00:00.000Z');
    expect(report).toMatchObject({agent:'STUDIO',mode:'read_only',total:1,owner_review_candidates:1,needs_scope_clarification:0,blocked_no_active_package:0,active_package_count:1});
    expect(report.items[0]).toMatchObject({
      discovery_record_id:'discovery-123',
      readiness:'owner_review_candidate',
      confirmed_need_recorded:true,
      requested_scope_recorded:true,
      proposal_request_evidence_recorded:true,
      budget_context_recorded:false,
    });
  });

  it('blocks a request when no active package is published',()=>{
    const report=buildStudioReadinessDigest([request],[],'2026-12-16T10:00:00.000Z');
    expect(report.blocked_no_active_package).toBe(1);
    expect(report.items[0].readiness).toBe('blocked_no_active_package');
  });

  it('requires proposal-request evidence, confirmed need and requested scope',()=>{
    const report=buildStudioReadinessDigest([{
      ...request,
      confirmed_need:'unknown',
      requested_scope:'',
      proposal_request_evidence:'short',
    }],[activePackage],'2026-12-16T10:00:00.000Z');
    expect(report.needs_scope_clarification).toBe(1);
    expect(report.items[0]).toMatchObject({
      readiness:'needs_scope_clarification',
      confirmed_need_recorded:false,
      requested_scope_recorded:false,
      proposal_request_evidence_recorded:false,
    });
  });

  it('never creates a proposal, quote or outbound message',()=>{
    const report=buildStudioReadinessDigest([request],[activePackage],'2026-12-16T10:00:00.000Z');
    expect(report.notes.join(' ')).toContain('not a proposal, quote, offer');
    expect(report.notes.join(' ')).toContain('No proposal is created');
  });
});
