import { describe, expect, it } from 'vitest';
import { hasOwnerVerifiedSaleAttestation, isSaleVerificationComplete, isValidPaymentEvidenceReference } from '../src/shared/saleVerification';

describe('payment evidence reference bounds', () => {
  it('accepts trimmed references from 8 through 500 characters', () => {
    expect(isValidPaymentEvidenceReference('  ref-1234  ')).toBe(true);
    expect(isValidPaymentEvidenceReference('x'.repeat(8))).toBe(true);
    expect(isValidPaymentEvidenceReference('x'.repeat(500))).toBe(true);
  });

  it.each([undefined, null, 123, {}, '', 'short', 'x'.repeat(501)])('rejects missing, non-string, blank, short or oversized references', (value) => {
    expect(isValidPaymentEvidenceReference(value)).toBe(false);
  });
});

describe('sale evidence owner attestations', () => {
  it('accepts only literal true for the matching attestation field', () => {
    expect(hasOwnerVerifiedSaleAttestation({owner_confirmed_written_acceptance:true},'owner_confirmed_written_acceptance')).toBe(true);
    expect(hasOwnerVerifiedSaleAttestation({owner_confirmed_payment_cleared:true},'owner_confirmed_payment_cleared')).toBe(true);
  });

  it.each([
    undefined,
    null,
    [],
    {},
    {owner_confirmed_written_acceptance:false},
    {owner_confirmed_written_acceptance:'true'},
    {owner_confirmed_written_acceptance:1},
    {owner_confirmed_payment_cleared:false},
    {owner_confirmed_payment_cleared:'true'},
    {owner_confirmed_payment_cleared:1},
  ])('rejects missing, false or malformed confirmations', (value) => {
    expect(hasOwnerVerifiedSaleAttestation(value,'owner_confirmed_written_acceptance')).toBe(false);
    expect(hasOwnerVerifiedSaleAttestation(value,'owner_confirmed_payment_cleared')).toBe(false);
  });
});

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

  it('requires an explicit ISO-8601 timezone and rejects ambiguous date strings', () => {
    for (const paidAt of ['2026-12-17T10:00:00','2026-12-17','12/17/2026 10:00','2026-02-30T10:00:00Z','2026-12-17T10:00:00+15:00']) {
      expect(isSaleVerificationComplete({
        acceptanceReference:'signed-scope-2026-01',
        paymentEvidenceReference:'bank-transfer-reference-123',
        paidAt,
      })).toBe(false);
    }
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
