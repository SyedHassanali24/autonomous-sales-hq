export type PublicClientIntake = {
  goal: string;
  business_name: string;
  website_url: string | null;
  market: string;
  target_audience: string;
  budget: string;
  timeline: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  consent: true;
  privacy_notice_version: string;
};

function boundedText(value: unknown, min: number, max: number): string | null {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFC').trim();
  if (normalized.length < min || normalized.length > max) return null;
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(normalized)) return null;
  return normalized;
}

function optionalText(value: unknown, max: number): string | null {
  if (value === undefined || value === null || value === '') return '';
  return boundedText(value, 1, max);
}

function normalizeWebsite(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 500) return undefined;
  try {
    const candidate = value.trim().startsWith('http://') || value.trim().startsWith('https://')
      ? value.trim()
      : 'https://' + value.trim();
    const url = new URL(candidate);
    const host = url.hostname.toLowerCase();
    // The website is stored as a reference only; this validator never fetches it.
    // Reject local/private-looking hostnames and credentials to avoid unsafe future reuse.
    if (url.protocol !== 'https:' || url.username || url.password || !host.includes('.') ||
        host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') ||
        /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) return undefined;
    url.search = '';
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return undefined;
  }
}

function normalizePhone(value: unknown): string | null | undefined {
  const raw = optionalText(value, 40);
  if (raw === null) return undefined;
  if (!raw) return null;
  const normalized = raw.replace(/[\s().-]/g, '');
  if (!/^\+?\d{7,20}$/.test(normalized)) return undefined;
  return normalized;
}

/**
 * Validate an untrusted public enquiry before any persistence is attempted.
 * Consent is explicit and versioned; proposal approval, marketing permission,
 * payment and permission to send a reply are deliberately outside this contract.
 */
export function parsePublicClientIntake(body: Record<string, unknown>): PublicClientIntake | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  // A non-empty or malformed hidden honeypot is treated as invalid and is never stored.
  const honeypot = body.company_website;
  if (honeypot !== undefined && honeypot !== null &&
      (typeof honeypot !== 'string' || honeypot.trim() !== '')) return null;
  if (body.consent !== true) return null;

  const goal = boundedText(body.goal, 4, 120);
  const businessName = boundedText(body.business_name, 2, 120);
  const market = boundedText(body.market, 2, 120);
  const audience = boundedText(body.target_audience, 2, 240);
  const contactName = boundedText(body.contact_name, 2, 80);
  const budget = optionalText(body.budget, 80);
  const timeline = optionalText(body.timeline, 80);
  const privacyNoticeVersion = boundedText(body.privacy_notice_version, 1, 40);
  const website = normalizeWebsite(body.website_url);
  const emailInput = optionalText(body.email, 254);
  const phone = normalizePhone(body.phone);

  if (!goal || !businessName || !market || !audience || !contactName ||
      budget === null || timeline === null || !privacyNoticeVersion ||
      website === undefined || emailInput === null || phone === undefined) return null;

  const email = emailInput ? emailInput.toLowerCase() : null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  if (!email && !phone) return null;

  return {
    goal,
    business_name: businessName,
    website_url: website,
    market,
    target_audience: audience,
    budget,
    timeline,
    contact_name: contactName,
    email,
    phone,
    consent: true,
    privacy_notice_version: privacyNoticeVersion,
  };
}
