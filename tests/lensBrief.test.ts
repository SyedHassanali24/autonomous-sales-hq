import { describe, expect, it } from 'vitest';
import { buildLensReviewBrief } from '../src/shared/lensBrief';
import type { LensWebsiteInspection } from '../src/shared/lensWebsite';

const inspection:LensWebsiteInspection = {
  fetched_at:'2026-12-22T05:20:00.000Z',
  requested_url:'https://review-fixture.example.com/',
  final_url:'https://review-fixture.example.com/',
  http_status:200,
  title:null,
  description:null,
  canonical_url:null,
  headings:['Menu','About'],
  has_mobile_viewport:false,
  has_structured_data:false,
  has_open_graph:{title:false,description:false,image:false},
  h1_count:0,
  image_count:4,
  images_without_alt:2,
  has_contact_link:false,
  has_whatsapp_link:false,
  social_platforms:[],
  noindex:false,
  page_bytes:2048,
  warnings:[],
  observations:[],
};

describe('LENS internal service-review brief',()=>{
  it('turns observed page signals into bounded review questions, not sales claims',()=>{
    const brief=buildLensReviewBrief({
      business_name:'Review Cafe',
      source_id:'source-1',
      source_url:inspection.requested_url,
      inspection,
      generated_at:'2026-12-22T05:21:00.000Z',
    });
    expect(brief).toMatchObject({
      kind:'internal_lens_review_brief',
      business_name:'Review Cafe',
      source_id:'source-1',
      inspected_at:inspection.fetched_at,
      page_title:null,
      no_customer_message_created:true,
      no_score_or_priority_changed:true,
    });
    expect(brief.findings.map(f=>f.code)).toEqual(expect.arrayContaining([
      'mobile_viewport_not_detected',
      'page_title_not_detected',
      'meta_description_not_detected',
      'open_graph_metadata_incomplete',
      'images_missing_alt_attribute',
      'structured_business_markup_not_detected',
      'contact_links_not_detected',
      'h1_structure_review',
    ]));
    expect(brief.findings.find(f=>f.code==='images_missing_alt_attribute')?.observation).toContain('2 of 4');
    expect(brief.review_questions.join(' ')).toContain('real mobile device');
    expect(brief.safeguards.join(' ')).toContain('No buyer intent');
    expect(JSON.stringify(brief)).not.toMatch(/buying intent verified|guaranteed sales|customer needs service/i);
  });

  it('produces no invented findings when the page signals are all present',()=>{
    const complete:LensWebsiteInspection={
      ...inspection,
      title:'Review Cafe',
      description:'Cafe in Karachi',
      has_mobile_viewport:true,
      has_structured_data:true,
      has_open_graph:{title:true,description:true,image:true},
      h1_count:1,
      images_without_alt:0,
      has_contact_link:true,
      has_whatsapp_link:true,
    };
    const brief=buildLensReviewBrief({
      business_name:'Review Cafe',
      source_id:'source-2',
      source_url:complete.requested_url,
      inspection:complete,
      generated_at:'2026-12-22T05:22:00.000Z',
    });
    expect(brief.findings).toEqual([]);
    expect(brief.safeguards.join(' ')).toContain('one HTML page');
    expect(brief.no_customer_message_created).toBe(true);
  });

  it('does not treat metrics absent from a legacy snapshot as missing website features',()=>{
    const legacy:LensWebsiteInspection={
      ...inspection,
      has_open_graph:undefined,
      h1_count:undefined,
      image_count:undefined,
      images_without_alt:undefined,
      observations:undefined,
    };
    const brief=buildLensReviewBrief({
      business_name:'Review Cafe',
      source_id:'legacy-source',
      source_url:legacy.requested_url,
      inspection:legacy,
      generated_at:'2026-12-22T05:24:00.000Z',
    });
    expect(brief.findings.map(f=>f.code)).not.toContain('open_graph_metadata_incomplete');
    expect(brief.findings.map(f=>f.code)).not.toContain('images_missing_alt_attribute');
    expect(brief.findings.map(f=>f.code)).not.toContain('h1_structure_review');
  });

  it('flags noindex separately so the Owner can confirm whether it is intentional',()=>{
    const brief=buildLensReviewBrief({
      business_name:'Review Cafe',
      source_id:'source-3',
      source_url:inspection.requested_url,
      inspection:{...inspection,noindex:true},
      generated_at:'2026-12-22T05:23:00.000Z',
    });
    expect(brief.findings.find(f=>f.code==='noindex_directive_detected')?.validation_question)
      .toContain('intentionally excluded');
  });
});
