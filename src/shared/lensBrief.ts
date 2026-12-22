import type { LensWebsiteInspection } from './lensWebsite';

export type LensReviewFinding = {
  code: string;
  observation: string;
  validation_question: string;
  discussion_area: 'mobile_website_review' | 'website_content_metadata' | 'social_sharing_preview' | 'image_accessibility_review' | 'local_business_markup' | 'contact_journey_review' | 'page_structure_review';
};

export type LensReviewBrief = {
  kind: 'internal_lens_review_brief';
  generated_at: string;
  business_name: string;
  source_id: string;
  source_url: string;
  inspected_at: string;
  page_title: string | null;
  findings: LensReviewFinding[];
  review_questions: string[];
  safeguards: string[];
  no_customer_message_created: true;
  no_score_or_priority_changed: true;
};

export function buildLensReviewBrief(input: {
  business_name: string;
  source_id: string;
  source_url: string;
  inspection: LensWebsiteInspection;
  generated_at: string;
}): LensReviewBrief {
  const {inspection} = input;
  const findings: LensReviewFinding[] = [];
  if (!inspection.has_mobile_viewport) findings.push({
    code:'mobile_viewport_not_detected',
    observation:'The inspected HTML did not contain a mobile viewport declaration.',
    validation_question:'Does the website render and work well on current mobile browsers and actual phone screens?',
    discussion_area:'mobile_website_review',
  });
  if (!inspection.title) findings.push({
    code:'page_title_not_detected',
    observation:'No non-empty HTML page title was detected.',
    validation_question:'Does this page have a clear, page-specific title that reflects the business and page content?',
    discussion_area:'website_content_metadata',
  });
  if (!inspection.description) findings.push({
    code:'meta_description_not_detected',
    observation:'No meta description was detected in the inspected HTML.',
    validation_question:'Would a concise, accurate search-result description help explain this page to visitors?',
    discussion_area:'website_content_metadata',
  });
  if (inspection.has_open_graph && (!inspection.has_open_graph.title || !inspection.has_open_graph.description || !inspection.has_open_graph.image)) findings.push({
    code:'open_graph_metadata_incomplete',
    observation:'One or more Open Graph title, description or image tags were not detected.',
    validation_question:'Do the business pages display an accurate, branded preview when shared on social or messaging platforms?',
    discussion_area:'social_sharing_preview',
  });
  if (inspection.images_without_alt !== undefined && inspection.image_count !== undefined && inspection.images_without_alt > 0) findings.push({
    code:'images_missing_alt_attribute',
    observation:inspection.images_without_alt+' of '+inspection.image_count+' inspected image tags had no alt attribute.',
    validation_question:'Which images communicate meaningful information and need an appropriate text alternative?',
    discussion_area:'image_accessibility_review',
  });
  if (!inspection.has_structured_data) findings.push({
    code:'structured_business_markup_not_detected',
    observation:'No JSON-LD or schema.org microdata was detected in the inspected HTML.',
    validation_question:'Would accurate structured business information be appropriate for this website and its content?',
    discussion_area:'local_business_markup',
  });
  if (!inspection.has_contact_link) findings.push({
    code:'contact_links_not_detected',
    observation:'No email, telephone or WhatsApp link was detected in the inspected page markup.',
    validation_question:'Can a visitor find the correct, current contact route through the page navigation or another part of the website?',
    discussion_area:'contact_journey_review',
  });
  if (inspection.noindex) findings.push({
    code:'noindex_directive_detected',
    observation:'The page markup or response header indicates that search indexing is disabled.',
    validation_question:'Is this page intentionally excluded from search engines, or should the site owner review that setting?',
    discussion_area:'website_content_metadata',
  });
  if (inspection.h1_count !== undefined && (inspection.h1_count === 0 || inspection.h1_count > 1)) findings.push({
    code:'h1_structure_review',
    observation:inspection.h1_count === 0 ? 'No H1 heading was detected.' : inspection.h1_count+' H1 headings were detected.',
    validation_question:'Does the visible page have a clear and useful primary heading for visitors?',
    discussion_area:'page_structure_review',
  });

  return {
    kind:'internal_lens_review_brief',
    generated_at:input.generated_at,
    business_name:input.business_name,
    source_id:input.source_id,
    source_url:input.source_url,
    inspected_at:inspection.fetched_at,
    page_title:inspection.title,
    findings,
    review_questions:[
      'Open the live page and confirm each observation still applies.',
      'Check the page on a real mobile device; HTML metadata alone does not prove usability.',
      'Ask the business owner which website goals or visitor problems matter before proposing work.',
      'Confirm ownership, scope, budget, timing and permission before preparing any customer-facing proposal or message.',
    ],
    safeguards:[
      'Internal discussion brief only; not a customer proposal, quote, message or diagnosis.',
      'Findings are based on one HTML page and may not describe the whole website.',
      'No buyer intent, service need, budget, customer consent or expected sales result is inferred.',
      'No lead score, CRM priority, deal, task, contact permission or outreach was created or changed.',
    ],
    no_customer_message_created:true,
    no_score_or_priority_changed:true,
  };
}
