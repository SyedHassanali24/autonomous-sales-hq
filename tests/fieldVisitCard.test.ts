import { describe, expect, it } from 'vitest';
import { buildFieldVisitCard, selectLatestFieldVisitInspection, type FieldVisitInspection } from '../src/shared/fieldVisitCard';

const business = {
  name: 'Example Cafe',
  industry: 'restaurant',
  city: 'Karachi',
  website_url: 'https://example.test',
  domain: 'example.test',
};

const inspection: FieldVisitInspection = {
  fetched_at: '2026-12-22T06:00:00.000Z',
  requested_url: 'https://example.test/',
  title: 'Example Cafe',
  description: 'A cafe website',
  canonical_url: 'https://example.test/',
  headings: ['Menu', 'Contact'],
  has_mobile_viewport: true,
  has_structured_data: false,
  has_open_graph: { title: true, description: false, image: true },
  h1_count: 1,
  image_count: 5,
  images_without_alt: 2,
  has_contact_link: true,
  has_whatsapp_link: false,
  social_platforms: ['instagram'],
  noindex: false,
};

describe('field visit card', () => {
  it('turns only saved page signals into a practical, internal conversation aid', () => {
    const card = buildFieldVisitCard({ business, inspection });
    expect(card.business_name).toBe('Example Cafe');
    expect(card.location).toBe('Karachi');
    expect(card.page_observations).toContain('Mobile viewport declaration: detected');
    expect(card.page_observations).toContain('Open Graph tags detected: 2 of 3');
    expect(card.page_observations).toContain('Image tags: 5 total; 2 without an alt attribute');
    expect(card.discovery_questions.length).toBeGreaterThanOrEqual(5);
    expect(card.visit_notes).toContain('Customer ke apne alfaaz mein stated need');
    expect(card.safeguards.join(' ')).toMatch(/public phone number or email is not marketing permission/i);
    expect(JSON.stringify(card)).not.toMatch(/verified demand|guaranteed sales|customer needs a website/i);
  });

  it('works without an inspection and does not invent website observations', () => {
    const card = buildFieldVisitCard({ business: { ...business, website_url: null, domain: null } });
    expect(card.website).toBe('Website not recorded');
    expect(card.page_observations).toEqual([]);
    expect(card.discovery_questions.length).toBeGreaterThan(0);
    expect(card.safeguards.join(' ')).toMatch(/not a customer diagnosis/i);
  });
  it('selects the newest valid snapshot and never uses a rejected source', () => {
    const older = { ...inspection, fetched_at: '2026-12-20T06:00:00.000Z' };
    const newer = { ...inspection, fetched_at: '2026-12-22T07:00:00.000Z', title: 'Newest saved page' };
    const rejectedNewest = { ...inspection, fetched_at: '2026-12-23T07:00:00.000Z', title: 'Rejected page' };

    const selected = selectLatestFieldVisitInspection([
      { status: 'verified', inspection: older },
      { status: 'rejected', inspection: rejectedNewest },
      { status: 'unverified', inspection: newer },
    ]);

    expect(selected?.title).toBe('Newest saved page');
  });

  it('ignores snapshots with invalid timestamps and returns null when none are usable', () => {
    const selected = selectLatestFieldVisitInspection([
      { status: 'verified', inspection: { ...inspection, fetched_at: 'not-a-date' } },
      { status: 'rejected', inspection },
      { status: 'unverified', inspection: null },
    ]);

    expect(selected).toBeNull();
  });
});
