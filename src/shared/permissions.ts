import { isPublicHostname } from './publicHostname';
import { normalizePhoneRoute } from './phoneRoute';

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

const DOT_ATOM_LOCAL_PART = /^[A-Za-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+\/=?^_`{|}~-]+)*$/;

function hasUsableEmailRoute(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const email = value.trim();
  if (email.length > 254) return false;
  const separator = email.lastIndexOf('@');
  if (separator <= 0 || separator !== email.indexOf('@')) return false;
  const local = email.slice(0, separator);
  const domain = email.slice(separator + 1);
  if (
    local.length > 64 ||
    local.startsWith('.') ||
    local.endsWith('.') ||
    local.includes('..') ||
    !DOT_ATOM_LOCAL_PART.test(local)
  ) return false;
  // A contact address must use a public DNS domain, not localhost, an IP or a special-use suffix.
  return isPublicHostname(domain);
}

function hasUsablePhoneRoute(value: unknown): boolean {
  return normalizePhoneRoute(value) !== null;
}

function hasUsableWebsiteRoute(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const reference = value.trim();
  if (!reference || reference.length > 500) return false;
  try {
    const url = new URL(reference);
    return url.protocol === 'https:' && !url.port && isPublicHostname(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Checks route data shape only; it is never proof of channel availability or consent. */
export function contactSupportsPermissionChannel(
  contact: PermissionChannelContact | null | undefined,
  channel: unknown,
): channel is PermissionChannel {
  if (!contact) return false;
  switch (channel) {
    case 'email': return hasUsableEmailRoute(contact.business_email);
    case 'whatsapp':
    case 'phone': return hasUsablePhoneRoute(contact.business_phone);
    case 'website_chat': return hasUsableWebsiteRoute(contact.public_source_url);
    default: return false;
  }
}
