export const discoveryInteractionTypes = ['in_person','inbound','referral','video_meeting','phone_call'] as const;
export const discoveryDecisionMakerStatuses = ['unknown','confirmed','not_decision_maker'] as const;
export const discoveryInterestLevels = ['unclear','low','medium','high','not_interested'] as const;

export type DiscoveryInput = {
  interaction_date: string;
  interaction_type: typeof discoveryInteractionTypes[number];
  decision_maker_status: typeof discoveryDecisionMakerStatuses[number];
  interest_level: typeof discoveryInterestLevels[number];
  existing_digital_setup: string;
  confirmed_need: string;
  requested_scope: string;
  timeline: string;
  budget_context: string;
  proposal_requested: boolean;
  proposal_request_evidence: string;
  next_step: string;
  follow_up_on: string;
};

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function todayInKarachi(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now);
  const year = parts.find(part => part.type === 'year')?.value;
  const month = parts.find(part => part.type === 'month')?.value;
  const day = parts.find(part => part.type === 'day')?.value;
  if (!year || !month || !day) throw new RangeError('Could not determine the current Karachi date.');
  return `${year}-${month}-${day}`;
}

function textField(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > max) return null;
  return value.trim();
}

/**
 * Validates only a real, owner-recorded customer discovery interaction.
 * A proposal request is captured as a fact, but never grants general marketing
 * consent and never sends a message or creates a proposal. Interaction dates
 * are capped at today's Asia/Karachi date; follow-ups cannot predate the interaction.
 */
export function validateDiscoveryInput(body: Record<string, unknown>, today = todayInKarachi()): DiscoveryInput | null {
  if (!isIsoDate(today) || !isIsoDate(body.interaction_date) || body.interaction_date > today) return null;
  if (typeof body.interaction_type !== 'string' ||
      !discoveryInteractionTypes.includes(body.interaction_type as DiscoveryInput['interaction_type'])) return null;
  if (typeof body.decision_maker_status !== 'string' ||
      !discoveryDecisionMakerStatuses.includes(body.decision_maker_status as DiscoveryInput['decision_maker_status'])) return null;
  if (typeof body.interest_level !== 'string' ||
      !discoveryInterestLevels.includes(body.interest_level as DiscoveryInput['interest_level'])) return null;
  if (typeof body.proposal_requested !== 'boolean') return null;

  if (body.proposal_requested && body.decision_maker_status !== 'confirmed') return null;

  const existingDigitalSetup = textField(body.existing_digital_setup, 1200);
  const confirmedNeed = textField(body.confirmed_need, 1500);
  const requestedScope = textField(body.requested_scope, 1200);
  const timeline = textField(body.timeline, 250);
  const budgetContext = textField(body.budget_context, 250);
  const proposalEvidence = textField(body.proposal_request_evidence, 500);
  const nextStep = textField(body.next_step, 500);
  const followUpOn = textField(body.follow_up_on, 10);

  if ([existingDigitalSetup, confirmedNeed, requestedScope, timeline, budgetContext, proposalEvidence, nextStep, followUpOn].some(value => value === null)) return null;
  if (confirmedNeed!.length < 8 || nextStep!.length < 3) return null;
  if (body.proposal_requested && proposalEvidence!.length < 8) return null;
  if (followUpOn && followUpOn !== '' && (!isIsoDate(followUpOn) || followUpOn < body.interaction_date)) return null;

  return {
    interaction_date: body.interaction_date,
    interaction_type: body.interaction_type as DiscoveryInput['interaction_type'],
    decision_maker_status: body.decision_maker_status as DiscoveryInput['decision_maker_status'],
    interest_level: body.interest_level as DiscoveryInput['interest_level'],
    existing_digital_setup: existingDigitalSetup!,
    confirmed_need: confirmedNeed!,
    requested_scope: requestedScope!,
    timeline: timeline!,
    budget_context: budgetContext!,
    proposal_requested: body.proposal_requested,
    proposal_request_evidence: proposalEvidence!,
    next_step: nextStep!,
    follow_up_on: followUpOn || '',
  };
}
