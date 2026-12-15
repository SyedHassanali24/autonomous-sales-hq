import { describe, expect, it } from 'vitest';
import { describeLensEvidence, validateSourceReview } from '../src/shared/lens';

describe('LENS owner-reviewed evidence', () => {
  it('requires a valid decision and a meaningful review note', () => {
    expect(validateSourceReview({status:'verified',review_note:'Checked official business page and confirmed current menu link.',evidence_summary:'Official page currently links to the restaurant menu.'})).toMatchObject({status:'verified'});
    expect(validateSourceReview({status:'maybe',review_note:'This seems okay to me.',evidence_summary:'Enough evidence for a long statement'})).toBeNull();
    expect(validateSourceReview({status:'verified',review_note:'looks okay',evidence_summary:'Enough evidence for a long statement'})).toBeNull();
  });
  it('does not allow an empty finding to be marked verified', () => {
    expect(validateSourceReview({status:'verified',review_note:'Reviewed the source carefully.',evidence_summary:'Too short'})).toBeNull();
  });
  it('keeps unverified and rejected evidence out of verified use', () => {
    expect(describeLensEvidence({status:'unverified',evidence_summary:'A directory listing exists.'}).evidence_state).toBe('unverified');
    expect(describeLensEvidence({status:'rejected',evidence_summary:'Listing is outdated.'}).allowed_use).toContain('Do not use');
    expect(describeLensEvidence({status:'verified',evidence_summary:'Official page currently lists opening hours.'}).evidence_state).toBe('owner_reviewed');
  });
});
