import { isPublicHostname } from './publicHostname';

export type ProposalInput = {
  discovery_record_id: string;
  service_package_id: string;
  proposal_title: string;
  valid_until: string;
  payment_terms: string;
  tax_treatment_note: string;
  scope_items: string[];
  exclusions: string[];
  assumptions: string[];
};

function dateOnly(value: unknown, optional = false): string | null {
  if (optional && (value === undefined || value === null || value === '')) return '';
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value + 'T00:00:00.000Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return null;
  return value;
}

function requiredText(value: unknown, min: number, max: number): string | null {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) return null;
  return value.trim();
}

function stringList(value: unknown, maxItems: number, maxLength: number, optional = false): string[] | null {
  if (optional && (value === undefined || value === null)) return [];
  if (!Array.isArray(value) || value.length > maxItems) return null;
  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || item.trim().length < 2 || item.trim().length > maxLength) return null;
    const clean = item.trim();
    if (items.includes(clean)) return null;
    items.push(clean);
  }
  return items;
}

/** Validates owner-prepared internal proposal data; no sending or acceptance is implied. */
export function validateProposalInput(body: Record<string, unknown>): ProposalInput | null {
  const discoveryId = requiredText(body.discovery_record_id, 8, 80);
  const packageId = requiredText(body.service_package_id, 8, 80);
  const title = requiredText(body.proposal_title, 3, 160);
  const paymentTerms = requiredText(body.payment_terms, 8, 500);
  const taxNote = requiredText(body.tax_treatment_note, 8, 500);
  const validUntil = dateOnly(body.valid_until, true);
  const scopeItems = stringList(body.scope_items, 20, 240);
  const exclusions = stringList(body.exclusions, 30, 240);
  const assumptions = stringList(body.assumptions, 20, 240, true);
  if (!discoveryId || !packageId || !title || !paymentTerms || !taxNote || validUntil === null ||
      !scopeItems || scopeItems.length === 0 || !exclusions || exclusions.length === 0 || !assumptions) return null;
  return {
    discovery_record_id: discoveryId,
    service_package_id: packageId,
    proposal_title: title,
    valid_until: validUntil,
    payment_terms: paymentTerms,
    tax_treatment_note: taxNote,
    scope_items: scopeItems,
    exclusions,
    assumptions,
  };
}

export function validateProposalApprovalNote(value: unknown): string | null {
  return requiredText(value, 10, 1000);
}

/** Prevents internal approval while tax classification is explicitly unresolved or unsupported. */
export function validateProposalTaxTreatmentNote(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const note = value.trim();
  if (note.length < 30 || note.length > 500) return null;
  const unresolvedTaxStatus = /\b(?:pending|awaiting|unresolved|undetermined|unconfirmed|unissued|provisional|tentative|preliminary|indicative|incomplete|under\s+review|review\s+(?:is\s+)?(?:ongoing|in progress|pending|incomplete)|not\s+(?:(?:yet|currently|formally|officially)\s+)?(?:confirmed|determined|established|verified|final|definitive|conclusive|binding|received|finali[sz]ed|resolved|settled|classified|issued|approved)|not\s+been\s+(?:confirmed|determined|established|verified|final|definitive|conclusive|binding|received|finali[sz]ed|resolved|settled|classified|issued|approved)|has\s+not\s+(?:(?:yet\s+)?(?:been\s+)?)?(?:confirmed|determined|established|verified|final|definitive|conclusive|binding|received|finali[sz]ed|resolved|settled|classified|issued|approved|responded)|have\s+not\s+(?:(?:yet\s+)?(?:been\s+)?)?(?:confirmed|determined|established|verified|final|definitive|conclusive|binding|received|finali[sz]ed|resolved|settled|classified|issued|approved|responded)|no\s+(?:(?:final|official|confirmed)\s+)?(?:SRB\s+)?(?:classification|determination|notification|advice|response)|(?:classification|tax\s+treatment|advice|determination)\s+(?:is\s+|remains?\s+)?(?:unclear|uncertain|unsettled|undetermined|undecided|not\s+final|nonbinding)|(?:is\s+|remains?\s+)still\s+(?:under\s+consideration|subject\s+to\s+change|unclear|uncertain|unsettled)|(?:is\s+)?still\s+(?:being\s+)?(?:considered|reviewed|determined|classified)|still\s+considering|(?:may|might|could)\s+(?:still\s+)?(?:change|vary|be\s+subject|be\s+(?:changed|revised|updated|reclassified))|subject\s+to\s+(?:change|further\s+)?(?:confirmation|review|advice|classification)|will\s+be\s+(?:confirmed|determined|issued|classified)\s+(?:later|after|once)|expects?\s+to\s+(?:confirm|determine|issue|classify|receive)|must\s+be\s+confirmed|to\s+be\s+confirmed|confirm(?:ation)?\s+before)\b/i;
  if (unresolvedTaxStatus.test(note)) return null;
  if (!/\b(SRB|tax adviser|tax advisor|accountant|written advice|classification letter|official notification)\b/i.test(note)) return null;
  if (!/\b(?:confirmed|reviewed|determined|issued|classified|approved)\b/i.test(note)) return null;
  return note;
}
/** Requires a durable HTTPS reference to the source the owner reviewed. */
export function validateProposalTaxEvidenceRef(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const reference = value.trim();
  if (!reference || reference.length > 1000) return null;

  try {
    const url = new URL(reference);
    if (url.protocol !== 'https:' || !url.hostname || url.port || url.username || url.password || !isPublicHostname(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export type ProposalTaxReview = {
  tax_treatment_note: string;
  tax_evidence_ref: string;
  tax_evidence_reviewed: true;
};

/** Requires all three parts of the owner attestation before internal approval. */
export function validateProposalTaxReview(body: Record<string, unknown>): ProposalTaxReview | null {
  const taxNote = validateProposalTaxTreatmentNote(body.tax_treatment_note);
  const evidenceRef = validateProposalTaxEvidenceRef(body.tax_evidence_ref);
  if (!taxNote || !evidenceRef || body.tax_evidence_reviewed !== true) return null;
  return {
    tax_treatment_note: taxNote,
    tax_evidence_ref: evidenceRef,
    tax_evidence_reviewed: true,
  };
}
