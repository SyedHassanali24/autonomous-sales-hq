export type FieldVisitInspection = {
  fetched_at: string;
  requested_url: string;
  title: string | null;
  description: string | null;
  canonical_url: string | null;
  headings: string[];
  has_mobile_viewport: boolean;
  has_structured_data: boolean;
  has_open_graph?: { title: boolean; description: boolean; image: boolean };
  h1_count?: number;
  image_count?: number;
  images_without_alt?: number;
  has_contact_link: boolean;
  has_whatsapp_link: boolean;
  social_platforms: string[];
  noindex: boolean;
};

export function selectLatestFieldVisitInspection(
  sources: Array<{ status: string; inspection: FieldVisitInspection | null }>,
): FieldVisitInspection | null {
  let latest: FieldVisitInspection | null = null;
  let latestTimestamp = Number.NEGATIVE_INFINITY;

  for (const source of sources) {
    if (source.status === 'rejected' || !source.inspection) continue;
    const timestamp = Date.parse(source.inspection.fetched_at);
    if (!Number.isFinite(timestamp) || timestamp <= latestTimestamp) continue;
    latest = source.inspection;
    latestTimestamp = timestamp;
  }

  return latest;
}

export type FieldVisitBusiness = {
  name: string;
  industry: string;
  city: string | null;
  website_url: string | null;
  domain: string | null;
};

export type FieldVisitCard = {
  business_name: string;
  industry: string;
  location: string;
  website: string;
  page_observations: string[];
  conversation_opening: string;
  discovery_questions: string[];
  visit_notes: string[];
  safeguards: string[];
};

export function buildFieldVisitCard(input: {
  business: FieldVisitBusiness;
  inspection?: FieldVisitInspection | null;
}): FieldVisitCard {
  const { business, inspection } = input;
  const pageObservations: string[] = [];

  if (inspection) {
    pageObservations.push('Inspected page: ' + inspection.requested_url);
    pageObservations.push('Snapshot captured: ' + inspection.fetched_at);
    pageObservations.push('HTML page title: ' + (inspection.title || 'No non-empty title detected'));
    pageObservations.push('HTML meta description: ' + (inspection.description || 'Not detected'));
    pageObservations.push('Mobile viewport declaration: ' + (inspection.has_mobile_viewport ? 'detected' : 'not detected'));
    pageObservations.push('Structured business data: ' + (inspection.has_structured_data ? 'detected' : 'not detected'));
    pageObservations.push('Contact link in page markup: ' + (inspection.has_contact_link ? 'detected' : 'not detected'));
    pageObservations.push('WhatsApp link in page markup: ' + (inspection.has_whatsapp_link ? 'detected' : 'not detected'));
    if (inspection.headings.length) pageObservations.push('Detected headings: ' + inspection.headings.join(' · '));
    if (inspection.canonical_url) pageObservations.push('Canonical URL: ' + inspection.canonical_url);
    if (inspection.social_platforms.length) pageObservations.push('Social links detected: ' + inspection.social_platforms.join(', '));
    if (inspection.has_open_graph) {
      const ogCount = Number(inspection.has_open_graph.title) + Number(inspection.has_open_graph.description) + Number(inspection.has_open_graph.image);
      pageObservations.push('Open Graph tags detected: ' + ogCount + ' of 3');
    }
    if (inspection.h1_count !== undefined) pageObservations.push('H1 heading count: ' + inspection.h1_count);
    if (inspection.image_count !== undefined && inspection.images_without_alt !== undefined) {
      pageObservations.push('Image tags: ' + inspection.image_count + ' total; ' + inspection.images_without_alt + ' without an alt attribute');
    }
    if (inspection.noindex) pageObservations.push('A noindex directive was detected in this page snapshot.');
  }

  return {
    business_name: business.name,
    industry: business.industry,
    location: business.city || 'Not recorded',
    website: business.website_url || business.domain || 'Website not recorded',
    page_observations: pageObservations,
    conversation_opening: 'Assalam-o-Alaikum. Main Brandwala Digital Studio se hoon. Hum restaurants ke liye professional websites aur digital menus banate hain. Main aapka current online setup samajhna chahta hoon. Kya owner ya online presence dekhne wale manager se 5–10 minute baat ho sakti hai?',
    discovery_questions: [
      'Customers abhi menu, location, timings aur contact details online kahan dekhte hain?',
      'Kya aapki apni website ya digital menu maujood hai? Us mein kya achha chal raha hai aur kya mushkil hai?',
      'Customers ke sab se common online sawalat ya requests kya hain?',
      'Aap sab se pehle kis cheez ko improve karna chahenge, aur kyun?',
      'Is kaam ka final decision kaun karega?',
      'Kya aap chahte hain ke Brandwala is need ke mutabiq kisi specific scope ka written proposal tayyar kare?',
    ],
    visit_notes: [
      'Person spoken to / role',
      'Customer ke apne alfaaz mein stated need',
      'Existing website/menu setup',
      'Requested scope (only what the customer asked for)',
      'Timeline (if volunteered)',
      'Budget context (optional; do not guess)',
      'Agreed next step and date',
      'Exact-channel follow-up permission and evidence reference (if granted)',
    ],
    safeguards: [
      'Internal preparation only; this card is not a customer diagnosis, quote, proposal or guarantee.',
      'Website observations describe one saved HTML snapshot and must be confirmed with the business.',
      'Do not infer customer need, decision-maker status, budget, buying intent or permission from public information.',
      'If the person is busy or not interested, thank them and stop. A public phone number or email is not marketing permission.',
    ],
  };
}
