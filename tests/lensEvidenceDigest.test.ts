import { describe, expect, it } from 'vitest';
import { buildLensEvidenceDigest, type LensSourceRecord } from '../src/shared/lensDigest';

const source=(overrides:Partial<LensSourceRecord> = {}):LensSourceRecord=>({
  id:'source-1',
  business_id:'business-1',
  business_name:'Cafe Example',
  source_url:'https://example.com/menu',
  source_name:'Official menu',
  collection_method:'manual',
  evidence_summary:'The menu page lists current opening hours.',
  captured_at:'2026-12-16T08:00:00.000Z',
  status:'verified',
  review_note:'Confirmed that the page is the restaurant-owned site.',
  reviewed_by_member_id:'owner-1',
  reviewed_at:'2026-12-16T09:00:00.000Z',
  ...overrides,
});

describe('LENS saved-source evidence digest',()=>{
  it('marks a source owner-reviewed only when a review note, actor and timestamp exist',()=>{
    const report=buildLensEvidenceDigest([source()],'2026-12-16T10:00:00.000Z');
    expect(report).toMatchObject({agent:'LENS',mode:'read_only',total:1,owner_reviewed:1,rejected:0,unverified:0});
    expect(report.items[0]).toMatchObject({
      evidence_state:'owner_reviewed',
      finding:'The menu page lists current opening hours.',
      review_note:'Confirmed that the page is the restaurant-owned site.',
    });
  });

  it('downgrades verified status when owner-review provenance is missing',()=>{
    const report=buildLensEvidenceDigest([source({review_note:null,reviewed_by_member_id:null,reviewed_at:null})],'2026-12-16T10:00:00.000Z');
    expect(report.owner_reviewed).toBe(0);
    expect(report.unverified).toBe(1);
    expect(report.items[0].allowed_use).toContain('Do not use this source');
  });

  it('preserves a rejected source and disallows it as supporting evidence',()=>{
    const report=buildLensEvidenceDigest([source({status:'rejected'})],'2026-12-16T10:00:00.000Z');
    expect(report.rejected).toBe(1);
    expect(report.items[0].evidence_state).toBe('rejected');
    expect(report.items[0].allowed_use).toContain('Do not use this source');
  });

  it('keeps unverified source evidence separate from verified facts',()=>{
    const report=buildLensEvidenceDigest([source({status:'unverified',review_note:null,reviewed_by_member_id:null,reviewed_at:null})],'2026-12-16T10:00:00.000Z');
    expect(report.unverified).toBe(1);
    expect(report.items[0].evidence_state).toBe('unverified');
  });

  it('does not fetch sources or alter lead scores and permissions',()=>{
    const report=buildLensEvidenceDigest([source()],'2026-12-16T10:00:00.000Z');
    expect(report.notes.join(' ')).toContain('No website or API is fetched');
    expect(report.notes.join(' ')).toContain('No lead, score, CRM priority');
  });
});
