import { describeLensEvidence } from './lens';

export type LensSourceRecord = {
  id: string;
  business_id: string;
  business_name: string;
  source_url: string;
  source_name: string;
  collection_method: string;
  evidence_summary: string | null;
  captured_at: string;
  status: string;
  review_note: string | null;
  reviewed_by_member_id: string | null;
  reviewed_at: string | null;
};

export function buildLensEvidenceDigest(records:LensSourceRecord[],generatedAt:string) {
  const items=records.map(source=>{
    const evidence=describeLensEvidence({
      status:source.status,
      evidence_summary:source.evidence_summary,
      review_note:source.review_note,
    });
    const ownerReviewRecorded=evidence.evidence_state==='owner_reviewed' &&
      !!source.review_note?.trim() &&
      !!source.reviewed_by_member_id &&
      !!source.reviewed_at;
    const state=evidence.evidence_state==='owner_reviewed'
      ? ownerReviewRecorded?'owner_reviewed' as const:'unverified' as const
      : evidence.evidence_state;
    return {
      source_id:source.id,
      business_id:source.business_id,
      business_name:source.business_name,
      source_name:source.source_name,
      source_url:source.source_url,
      collection_method:source.collection_method,
      captured_at:source.captured_at,
      evidence_state:state,
      finding:evidence.finding,
      review_note:source.review_note||'',
      allowed_use:state==='owner_reviewed'
        ? evidence.allowed_use
        : state==='rejected'
          ? evidence.allowed_use
          : 'Do not use this source as a verified fact or SIGNAL scoring evidence until an owner reviews the specific claim.',
    };
  });
  return {
    agent:'LENS',
    mode:'read_only',
    generated_at:generatedAt,
    total:items.length,
    owner_reviewed:items.filter(item=>item.evidence_state==='owner_reviewed').length,
    rejected:items.filter(item=>item.evidence_state==='rejected').length,
    unverified:items.filter(item=>item.evidence_state==='unverified').length,
    items,
    notes:[
      'This digest reads only saved CRM source records and owner-review events.',
      'No website or API is fetched; source content is not refreshed or independently verified.',
      'Only the specific statement documented in an owner-reviewed finding may be used as supporting evidence.',
      'No lead, score, CRM priority, proposal or outbound message is created or changed.',
    ],
  };
}
