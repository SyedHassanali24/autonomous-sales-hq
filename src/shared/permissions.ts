export function hasOwnerVerifiedPermissionAttestation(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return (value as Record<string, unknown>).owner_confirmed_explicit_permission === true;
}
