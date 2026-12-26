export type ManualPipelineTransitionError =
  | 'INVALID_PIPELINE_STAGE'
  | 'PAYMENT_VERIFICATION_REQUIRED'
  | 'CUSTOMER_ACCEPTANCE_REQUIRED'
  | 'PIPELINE_STAGE_LOCKED';

/**
 * Proposal and Won are evidence-backed workflow states, not editable labels.
 * Customer acceptance records Proposal; owner-verified cleared payment records Won.
 */
export function validateManualPipelineTransition(
  currentStage: string,
  nextStage: unknown,
  allowedStages: ReadonlySet<string>,
): ManualPipelineTransitionError | null {
  if (typeof nextStage !== 'string' || !allowedStages.has(nextStage)) return 'INVALID_PIPELINE_STAGE';
  if (nextStage === currentStage) return null;
  if (currentStage === 'proposal' || currentStage === 'won') return 'PIPELINE_STAGE_LOCKED';
  if (nextStage === 'proposal') return 'CUSTOMER_ACCEPTANCE_REQUIRED';
  if (nextStage === 'won') return 'PAYMENT_VERIFICATION_REQUIRED';
  return null;
}

/** A new CRM record always begins in New; lifecycle stages require later evidence. */
export function validateInitialPipelineStage(value: unknown): boolean {
  return value === undefined || value === null || value === 'new';
}
