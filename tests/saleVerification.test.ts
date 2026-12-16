import { describe, expect, it } from 'vitest';
import { hasOwnerVerifiedSaleAttestation, isSaleVerificationComplete } from '../src/shared/saleVerification';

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
