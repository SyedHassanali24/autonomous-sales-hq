export type CloserDiscovery = {
  interaction_date: string;
  decision_maker_status: 'unknown' | 'confirmed' | 'not_decision_maker';
  interest_level: 'unclear' | 'low' | 'medium' | 'high' | 'not_interested';
  confirmed_need: string;
  requested_scope: string;
  timeline: string;
  budget_context: string;
  proposal_requested: number | boolean;
  proposal_request_evidence: string;
  next_step: string;
  follow_up_on: string | null;
};

export type CloserSummary = {
  basis: 'recorded_customer_discovery';
  interaction_date: string;
  qualification: 'not_qualified' | 'needs_clarification' | 'discovery_recorded';
  recorded_facts: {
    decision_maker_status: CloserDiscovery['decision_maker_status'];
    interest_level: CloserDiscovery['interest_level'];
    confirmed_need: string;
    requested_scope: string;
    timeline: string;
    budget_context: string;
    proposal_requested: boolean;
    proposal_request_evidence: string;
  };
  next_step: string;
  follow_up_on: string | null;
  suggestions: string[];
  limitations: string[];
};

/** Deterministic internal sales support. Never infers intent, budget, urgency or consent. */
export function buildCloserSummary(record: CloserDiscovery): CloserSummary {
  const proposalRequested = record.proposal_requested === true || record.proposal_requested === 1;
  const suggestions: string[] = [];
  let qualification: CloserSummary['qualification'] = 'discovery_recorded';

  if (record.decision_maker_status === 'not_decision_maker') {
    qualification = 'not_qualified';
    suggestions.push('Ask whether the appropriate decision-maker can join a future discussion; do not treat this contact as an approver.');
  } else if (record.decision_maker_status === 'unknown') {
    qualification = 'needs_clarification';
    suggestions.push('Confirm whether the contact is the decision-maker before preparing a customer-facing proposal.');
  }

  if (record.interest_level === 'not_interested') {
    qualification = 'not_qualified';
    suggestions.push('Respect the recorded lack of interest; do not schedule promotional follow-up unless the customer later requests it.');
  } else if (record.interest_level === 'unclear') {
    qualification = qualification === 'not_qualified' ? qualification : 'needs_clarification';
    suggestions.push('Clarify interest directly in the next customer-initiated or agreed conversation.');
  }

  if (proposalRequested && record.decision_maker_status === 'confirmed' && record.interest_level !== 'not_interested') {
    suggestions.push('A proposal request is recorded. Check the Proposal Desk gates and active package before preparing an internal draft.');
  } else if (!proposalRequested) {
    suggestions.push('No proposal request is recorded; do not create a proposal or imply that one was requested.');
  }

  if (!record.timeline.trim()) suggestions.push('Timeline was not provided; ask only if it is relevant to the customer\'s stated need.');
  if (!record.budget_context.trim()) suggestions.push('Budget was not provided; do not estimate or infer a budget.');
  if (!record.requested_scope.trim()) suggestions.push('Requested scope is not recorded; clarify deliverables before suggesting a package.');

  return {
    basis: 'recorded_customer_discovery',
    interaction_date: record.interaction_date,
    qualification,
    recorded_facts: {
      decision_maker_status: record.decision_maker_status,
      interest_level: record.interest_level,
      confirmed_need: record.confirmed_need,
      requested_scope: record.requested_scope,
      timeline: record.timeline,
      budget_context: record.budget_context,
      proposal_requested: proposalRequested,
      proposal_request_evidence: record.proposal_request_evidence,
    },
    next_step: record.next_step,
    follow_up_on: record.follow_up_on,
    suggestions,
    limitations: [
      'Internal guidance only; it does not contact customers, create tasks, send messages or create proposals.',
      'A proposal request is not general marketing consent.',
      'No need, budget, urgency, buying intent or contact permission is inferred beyond the recorded fields.',
    ],
  };
}
