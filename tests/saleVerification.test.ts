import { describe, expect, it } from 'vitest';
import { isSaleVerificationComplete } from '../src/shared/saleVerification';

describe('first-sale verification guard', () => {
  it('requires both customer acceptance and payment evidence', () => {
    expect(isSaleVerificationComplete({
      acceptanceReference:'signed-scope-2026-01',
      paymentEvidenceReference:'bank-transfer-reference-123',
      paidAt:new Date().toISOString(),
    })).toBe(true);
    expect(isSaleVerificationComplete({
      acceptanceReference:'short',
      paymentEvidenceReference:'bank-transfer-reference-123',
      paidAt:new Date().toISOString(),
    })).toBe(false);
    expect(isSaleVerificationComplete({
      acceptanceReference:'signed-scope-2026-01',
      paymentEvidenceReference:'short',
      paidAt:new Date().toISOString(),
    })).toBe(false);
  });

  it('rejects invalid or future payment dates', () => {
    expect(isSaleVerificationComplete({
      acceptanceReference:'signed-scope-2026-01',
      paymentEvidenceReference:'bank-transfer-reference-123',
      paidAt:'not-a-date',
    })).toBe(false);
    expect(isSaleVerificationComplete({
      acceptanceReference:'signed-scope-2026-01',
      paymentEvidenceReference:'bank-transfer-reference-123',
      paidAt:new Date(Date.now()+60*60*1000).toISOString(),
    })).toBe(false);
  });
});
