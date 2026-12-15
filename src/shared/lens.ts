export type SourceReviewStatus = 'verified' | 'rejected';

export function validateSourceReview(input: { status: unknown; review_note: unknown; evidence_summary: unknown }): { status: SourceReviewStatus; review_note: string } | null {
  if (input.status !== 'verified' && input.status !== 'rejected') return null;
  if (typeof input.review_note !== 'string') return null;
  const note = input.review_note.trim();
  if (note.length < 12 || note.length > 1000) return null;
  if (input.status === 'verified' && (typeof input.evidence_summary !== 'string' || input.evidence_summary.trim().length < 20)) return null;
  return { status: input.status, review_note: note };
}

/** Verification means a human owner checked the linked public source and documented what it supports. */
export function describeLensEvidence(input: { status: string; evidence_summary: string | null; review_note?: string | null }) {
  if (input.status === 'verified') return {
    evidence_state: 'owner_reviewed' as const,
    finding: input.evidence_summary || '',
    review_note: input.review_note || '',
    allowed_use: 'May support only the specific factual statement documented by the owner review.',
  };
  if (input.status === 'rejected') return {
    evidence_state: 'rejected' as const,
    finding: input.evidence_summary || '',
    review_note: input.review_note || '',
    allowed_use: 'Do not use this source as supporting evidence.',
  };
  return {
    evidence_state: 'unverified' as const,
    finding: input.evidence_summary || '',
    review_note: input.review_note || '',
    allowed_use: 'Do not use this source as a verified fact or scoring evidence.',
  };
}
