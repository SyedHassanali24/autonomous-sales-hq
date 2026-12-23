export function hasOwnerVerifiedPermissionAttestation(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  return (value as Record<string, unknown>).owner_confirmed_explicit_permission === true;
}

export type PermissionChannel = 'email' | 'whatsapp' | 'phone' | 'website_chat';

export type PermissionChannelContact = {
  business_email?: string | null;
  business_phone?: string | null;
  public_source_url?: string | null;
};

/** Returns whether a contact has the route required by a channel; this is not consent. */
export function contactSupportsPermissionChannel(
  contact: PermissionChannelContact | null | undefined,
  channel: unknown,
): channel is PermissionChannel {
  if (!contact) return false;
  switch (channel) {
    case 'email': return typeof contact.business_email === 'string' && contact.business_email.trim().length > 0;
    case 'whatsapp':
    case 'phone': return typeof contact.business_phone === 'string' && contact.business_phone.trim().length > 0;
    case 'website_chat': return typeof contact.public_source_url === 'string' && contact.public_source_url.trim().length > 0;
    default: return false;
  }
}
