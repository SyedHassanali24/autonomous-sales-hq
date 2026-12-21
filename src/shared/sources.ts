export type SourceAccessMethod = 'manual_research' | 'documented_api' | 'owner_provided' | 'manual_import';
export type SourceRegistryStatus = 'under_review' | 'approved' | 'blocked';

/**
 * Normalize an HTTPS reference while refusing embedded credentials.
 * URLs stored as source metadata must not carry embedded URL user-info credentials.
 */
export function normalizeCredentialFreeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const candidate = value.trim();
  if (!candidate || candidate.length > 1000) return null;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function validateSourceApproval(input: {
  status: SourceRegistryStatus;
  reviewNotes: unknown;
  accessMethod: SourceAccessMethod;
  automationAllowed: boolean;
  baseUrl: string | null;
  termsUrl: string | null;
}): { ok: true; reviewNotes: string } | { ok: false; error: string } {
  if (typeof input.reviewNotes !== 'string') return { ok: false, error: 'SOURCE_REVIEW_NOTE_REQUIRED' };
  const reviewNotes = input.reviewNotes.trim();
  if (input.status === 'approved' && reviewNotes.length < 40) {
    return { ok: false, error: 'SOURCE_APPROVAL_REQUIRES_EVIDENCE_NOTE' };
  }
  if (input.status !== 'approved' && reviewNotes.length < 20) {
    return { ok: false, error: 'SOURCE_REVIEW_NOTE_TOO_SHORT' };
  }
  if (input.status === 'approved' && !normalizeCredentialFreeHttpsUrl(input.baseUrl)) {
    return { ok: false, error: 'SOURCE_BASE_URL_MUST_BE_CREDENTIAL_FREE_HTTPS' };
  }
  if (input.status === 'approved' && input.termsUrl !== null && !normalizeCredentialFreeHttpsUrl(input.termsUrl)) {
    return { ok: false, error: 'TERMS_URL_MUST_BE_CREDENTIAL_FREE_HTTPS' };
  }
  if (input.automationAllowed && !canAutomateSource({
    accessMethod: input.accessMethod,
    status: input.status,
    automationAllowed: true,
    termsUrl: input.termsUrl,
  })) {
    return { ok: false, error: 'AUTOMATION_REQUIRES_APPROVED_DOCUMENTED_API_AND_HTTPS_TERMS' };
  }
  return { ok: true, reviewNotes };
}

export function canAutomateSource(input: {
  accessMethod: SourceAccessMethod;
  status: SourceRegistryStatus;
  automationAllowed: boolean;
  termsUrl: string | null;
}): boolean {
  if (input.status !== 'approved' || !input.automationAllowed) return false;
  if (input.accessMethod !== 'documented_api' || !normalizeCredentialFreeHttpsUrl(input.termsUrl)) return false;
  return true;
}
