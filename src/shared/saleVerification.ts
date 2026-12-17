export interface SaleVerificationInput {
  acceptanceReference: string;
  paymentEvidenceReference: string;
  paidAt: string;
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
  // Date.parse alone accepts implementation-dependent formats and timezone-free values.
  if (!/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?(?:Z|[+-](?:0\\d|1[0-4]):[0-5]\\d)$/.test(input.paidAt)) return false;
  const paidAt = Date.parse(input.paidAt);
  if (!Number.isFinite(paidAt)) return false;
  return paidAt <= Date.now() + 60_000;
}
