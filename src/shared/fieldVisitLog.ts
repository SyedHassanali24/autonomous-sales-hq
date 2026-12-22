export const fieldVisitOutcomes = [
  'owner_unavailable',
  'asked_to_return',
  'not_interested',
  'conversation_completed',
  'visit_not_completed',
] as const;

export type FieldVisitOutcome = typeof fieldVisitOutcomes[number];

export type FieldVisitInput = {
  visit_date: string;
  outcome: FieldVisitOutcome;
  notes: string;
  next_step: string;
};

function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false;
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

function boundedText(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > max) return null;
  return value.trim();
}

/**
 * Validates a factual visit attempt/outcome only. It deliberately has no
 * contact-permission, customer-need, proposal, score or outbound fields.
 */
export function validateFieldVisitInput(body: Record<string, unknown>, today = todayInKarachi()): FieldVisitInput | null {
  if (!isIsoDate(today) || !isIsoDate(body.visit_date) || body.visit_date > today) return null;
  if (typeof body.outcome !== 'string' || !fieldVisitOutcomes.includes(body.outcome as FieldVisitOutcome)) return null;

  const notes = boundedText(body.notes, 1200);
  const nextStep = boundedText(body.next_step, 400);
  if (notes === null || nextStep === null || nextStep.length < 3) return null;

  return {
    visit_date: body.visit_date,
    outcome: body.outcome as FieldVisitOutcome,
    notes,
    next_step: nextStep,
  };
}
