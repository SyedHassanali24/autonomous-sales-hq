export interface SaleVerificationInput {
  acceptanceReference: string;
  paymentEvidenceReference: string;
  paidAt: string;
}

/** Require a bounded, non-blank evidence reference before it enters durable audit data. */
export function isValidPaymentEvidenceReference(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 8 && value.trim().length <= 500;
}

export type SaleAttestationKey =
  | 'owner_confirmed_written_acceptance'
  | 'owner_confirmed_payment_cleared';

/**
 * Accept only an explicit boolean confirmation for the exact sale-evidence step.
 * This records owner accountability; it does not independently authenticate the evidence.
 */
export function hasOwnerVerifiedSaleAttestation(value: unknown, key: SaleAttestationKey): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return (value as Record<string, unknown>)[key] === true;
}

export function isSaleVerificationComplete(input: SaleVerificationInput): boolean {
  if (input.acceptanceReference.trim().length < 8) return false;
  if (input.paymentEvidenceReference.trim().length < 8) return false;
  // Require an unambiguous ISO-8601 instant with an explicit timezone.
  // Validate the calendar date independently; Date.parse normalizes some impossible dates.
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.exec(input.paidAt);
  if (!match) return false;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);
  const hour = Number(match[4]), minute = Number(match[5]), second = Number(match[6]);
  const offset = match[7];
  const calendar = new Date(0);
  calendar.setUTCFullYear(year, month - 1, day);
  if (month < 1 || month > 12 || calendar.getUTCFullYear() !== year ||
      calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day ||
      hour > 23 || minute > 59 || second > 59 ||
      (offset !== 'Z' && /14:(?!00)/.test(offset))) return false;
  const paidAt = Date.parse(input.paidAt);
  if (!Number.isFinite(paidAt)) return false;
  return paidAt <= Date.now() + 60_000;
}
