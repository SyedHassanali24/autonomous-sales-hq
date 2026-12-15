export interface SaleVerificationInput {
  acceptanceReference: string;
  paymentEvidenceReference: string;
  paidAt: string;
}

export function isSaleVerificationComplete(input: SaleVerificationInput): boolean {
  if (input.acceptanceReference.trim().length < 8) return false;
  if (input.paymentEvidenceReference.trim().length < 8) return false;
  const paidAt = Date.parse(input.paidAt);
  if (!Number.isFinite(paidAt)) return false;
  return paidAt <= Date.now() + 60_000;
}
