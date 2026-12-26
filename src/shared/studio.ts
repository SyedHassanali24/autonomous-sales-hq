export type StudioProposalRequest = {
  discovery_record_id: string;
  business_id: string;
  business_name: string;
  interaction_date: string;
  confirmed_need: string;
  requested_scope: string;
  proposal_request_evidence: string;
  timeline: string;
  budget_context: string;
};

export type StudioActivePackage = {
  service_package_id: string;
  service_id: string;
  name: string;
  description: string;
  service_name: string;
  currency: string;
  price_minor: number;
  delivery_days_min: number | null;
  delivery_days_max: number | null;
};

/** Deterministic owner-review readiness only. It never writes or drafts proposals. */
export function buildStudioReadinessDigest(
  requests: StudioProposalRequest[],
  packages: StudioActivePackage[],
  generatedAt: string,
) {
  const items=requests.map(request=>{
    const hasConfirmedNeed=request.confirmed_need.trim().length>=8;
    const hasRequestedScope=request.requested_scope.trim().length>=8;
    const hasProposalRequestEvidence=request.proposal_request_evidence.trim().length>=8;
    const packageAvailable=packages.length>0;
    const readiness= !packageAvailable
      ? 'blocked_no_active_package' as const
      : !hasConfirmedNeed || !hasRequestedScope || !hasProposalRequestEvidence
        ? 'needs_scope_clarification' as const
        : 'owner_review_candidate' as const;
    return {
      discovery_record_id:request.discovery_record_id,
      business_id:request.business_id,
      business_name:request.business_name,
      interaction_date:request.interaction_date,
      readiness,
      confirmed_need_recorded:hasConfirmedNeed,
      requested_scope_recorded:hasRequestedScope,
      proposal_request_evidence_recorded:hasProposalRequestEvidence,
      timeline_recorded:request.timeline.trim().length>0,
      budget_context_recorded:request.budget_context.trim().length>0,
      available_active_packages:packages.length,
      next_step:readiness==='owner_review_candidate'
        ? 'Owner reviews the customer request, selects an active package, and separately verifies scope, tax, price, delivery capacity and terms.'
        : readiness==='blocked_no_active_package'
          ? 'Owner must publish an appropriate service and package before any proposal can be prepared.'
          : 'Clarify the recorded need, requested deliverables and proposal-request evidence before any proposal work.',
    };
  });
  return {
    agent:'STUDIO',
    mode:'read_only',
    generated_at:generatedAt,
    total:items.length,
    owner_review_candidates:items.filter(item=>item.readiness==='owner_review_candidate').length,
    needs_scope_clarification:items.filter(item=>item.readiness==='needs_scope_clarification').length,
    blocked_no_active_package:items.filter(item=>item.readiness==='blocked_no_active_package').length,
    active_package_count:packages.length,
    items,
    notes:[
      'Only saved explicit proposal requests from confirmed decision-makers are considered.',
      'A readiness candidate is not a proposal, quote, offer, or customer commitment.',
      'No package is automatically selected; tax, price, capacity and customer terms require separate owner review.',
      'No proposal is created, approved, delivered, or sent.',
      'No customer is contacted.',
    ],
  };
}
