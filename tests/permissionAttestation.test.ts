import { describe, expect, it } from 'vitest';
import { hasOwnerVerifiedPermissionAttestation } from '../src/shared/permissions';

describe('explicit contact permission attestation', () => {
  it('accepts only an explicit boolean owner confirmation', () => {
    expect(hasOwnerVerifiedPermissionAttestation({
      owner_confirmed_explicit_permission: true,
    })).toBe(true);
  });

  it.each([
    undefined,
    null,
    [],
    {},
    { owner_confirmed_explicit_permission: false },
    { owner_confirmed_explicit_permission: 'true' },
    { owner_confirmed_explicit_permission: 1 },
  ])('rejects missing, false or malformed attestations', (value) => {
    expect(hasOwnerVerifiedPermissionAttestation(value)).toBe(false);
  });
});
