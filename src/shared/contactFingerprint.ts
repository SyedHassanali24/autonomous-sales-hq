export type ContactFingerprintChannel = 'email' | 'whatsapp' | 'phone' | 'website_chat';

export type ContactFingerprintInput = {
  channel: ContactFingerprintChannel;
  email?: string | null;
  phone?: string | null;
  contact_id?: string | null;
};

/**
 * Returns a versioned SHA-256 fingerprint for an exact channel/recipient.
 * Raw contact details are never persisted in suppression_list.
 * A null result is a fail-closed signal: do not prepare a draft.
 */
export async function createContactFingerprint(input: ContactFingerprintInput): Promise<string | null> {
  let canonicalRecipient: string;
  if (input.channel === 'email') {
    const email = (input.email || '').normalize('NFKC').trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    canonicalRecipient = email;
  } else if (input.channel === 'whatsapp' || input.channel === 'phone') {
    if (typeof input.phone !== 'string') return null;
    const phone = input.phone.normalize('NFKC').trim();
    if (phone.length < 7 || phone.length > 40 || !/^[+0-9()\s.-]+$/.test(phone)) return null;
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return null;
    canonicalRecipient = digits;
  } else {
    const contactId = (input.contact_id || '').trim();
    if (!contactId || contactId.length > 128) return null;
    canonicalRecipient = 'contact:' + contactId;
  }

  try {
    const payload = new TextEncoder().encode(
      'autonomous-sales-hq:contact-suppression:v1:' + input.channel + ':' + canonicalRecipient,
    );
    const digest = await globalThis.crypto.subtle.digest('SHA-256', payload);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}
