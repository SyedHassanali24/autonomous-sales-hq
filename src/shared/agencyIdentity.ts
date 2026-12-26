import { isPublicHostname } from './publicHostname';

export type AgencyIdentityAttestation = {
  evidence_ref: string;
  legal_name_matches_document: true;
  owner_authorized_to_attest: true;
};

/**
 * Validates an explicit Owner review of an official agency identity reference.
 * This records owner accountability; it does not claim independent certification.
 */
export function validateAgencyIdentityAttestation(body: Record<string, unknown>): AgencyIdentityAttestation | null {
  if (body.legal_name_matches_document !== true || body.owner_authorized_to_attest !== true) return null;
  if (typeof body.evidence_ref !== 'string') return null;
  const reference = body.evidence_ref.trim();
  if (!reference || reference.length > 1000) return null;
  try {
    const url = new URL(reference);
    if (url.protocol !== 'https:' || !url.hostname || url.port || url.username || url.password || !isPublicHostname(url.hostname)) return null;
    return {
      evidence_ref: url.toString(),
      legal_name_matches_document: true,
      owner_authorized_to_attest: true,
    };
  } catch {
    return null;
  }
}
