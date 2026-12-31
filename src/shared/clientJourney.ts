export type ClientJourneyPlan = {
  service: string;
  outcome: string;
  deliverables: string[];
  reviewNotes: string[];
};

/**
 * Creates a transparent, deterministic starting point for owner review.
 * This is not an AI output, quote, confirmed scope or delivery promise.
 */
export function buildJourneyPlan(goal: string): ClientJourneyPlan {
  if (goal.includes('website')) return {
    service: 'Website Launch & Conversion Setup',
    outcome: 'Give customers a clear, trustworthy place to understand the business and make an enquiry.',
    deliverables: ['Page structure and content outline', 'Responsive website concept', 'Clear call-to-action and contact path', 'Basic technical SEO and launch QA'],
    reviewNotes: ['Confirm required pages, languages and content ownership.', 'Confirm domain, hosting and any third-party integrations before final quotation.'],
  };
  if (goal.includes('Google')) return {
    service: 'SEO Foundations & Local Visibility',
    outcome: 'Improve how customers discover the business and understand its services through search.',
    deliverables: ['Technical and on-page SEO review', 'Search intent and keyword opportunity plan', 'Priority page improvements', 'Measurement and reporting setup'],
    reviewNotes: ['Confirm target service areas and priority services.', 'No ranking position or revenue outcome is guaranteed.'],
  };
  if (goal.includes('automatically')) return {
    service: 'Business AI Assistant & Customer Handoff',
    outcome: 'Help customers get useful answers quickly while routing uncertain or sensitive questions to a person.',
    deliverables: ['FAQ and knowledge-base structure', 'Conversation flow and escalation rules', 'Website chat experience concept', 'Safety and handoff test checklist'],
    reviewNotes: ['Confirm approved knowledge sources and prohibited answers.', 'Confirm supported channels and human response ownership.'],
  };
  if (goal.includes('branding') || goal.includes('graphics')) return {
    service: 'Brand Identity & Creative Assets',
    outcome: 'Create a consistent visual presentation across the business touchpoints customers see.',
    deliverables: ['Visual direction and reference board', 'Core social and campaign graphic concepts', 'Typography and colour guidance', 'Export and usage handover checklist'],
    reviewNotes: ['Confirm existing logo/source files and brand usage rights.', 'Confirm required formats, sizes and number of revisions.'],
  };
  if (goal.includes('sell products')) return {
    service: 'E-commerce Store Setup',
    outcome: 'Help customers browse products and place orders through a clear online shopping journey.',
    deliverables: ['Store structure and product-category plan', 'Product page and cart/checkout concept', 'Order notification and fulfilment flow outline', 'Mobile, checkout and security QA checklist'],
    reviewNotes: ['Confirm product count, shipping rules, returns and payment provider.', 'Live payment or order integrations require separate client authorization.'],
  };
  return {
    service: 'Business Discovery & Growth Roadmap',
    outcome: 'Clarify the highest-value digital improvement before committing to a service or budget.',
    deliverables: ['Short business discovery summary', 'Prioritized opportunity list', 'Recommended service options', 'Next-step scope and estimate checklist'],
    reviewNotes: ['A short human discovery review is needed before a fixed quotation.', 'The client can revise goals and preferences before approving scope.'],
  };
}
