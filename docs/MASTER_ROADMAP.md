# Autonomous Sales HQ — Master Roadmap

## Product identity and locked decisions

- Product: Autonomous Sales HQ.
- Repository: autonomous-sales-hq.
- Tagline: Your AI-powered growth desk.
- Theme: midnight navy, slate, electric violet, cyan and restrained success green.
- Initial market: Karachi, Pakistan.
- First niche: independent restaurants and cafes.
- First offer: Restaurant Digital Starter — responsive website, digital menu, gallery, location and enquiry channel.
- Default mode: Assisted.
- All agents initially disabled; global outbound pause enabled.
- AI assistant must identify itself as AI and must not impersonate a human employee.

## Agent roster

| Agent | Responsibility |
|---|---|
| ORBIT | Central manager and task coordinator |
| SCOUT | Lead discovery using approved sources |
| LENS | Public business research |
| SIGNAL | Explainable 0–100 lead score |
| ECHO | Personalized transparent outreach drafts |
| RELAY | Inbound conversations and handover |
| CLOSER | Qualification and sales support |
| PULSE | Consent-aware follow-up task tracking |
| STUDIO | Proposals and quotations for approval |
| BEACON | Sales funnel analytics |

These are workflows coordinated by one lightweight engine, not ten always-running models.

## End-to-end workflow

1. Owner configures agency identity, services, scope, prices and working hours.
2. Owner approves data source, access method and terms.
3. SCOUT creates candidate records with source URL and collection timestamp.
4. LENS researches only observable public business information.
5. SIGNAL scores fit, digital gap, contactability and market match.
6. Duplicate, source policy and suppression checks run.
7. ECHO creates an outreach draft based on a specific observation.
8. Owner verifies identity, channel permission, consent evidence and message.
9. Send only when channel rules permit, current permission evidence exists and owner approves.
10. RELAY records replies and provides clear AI disclosure and human handover.
11. STUDIO prepares scoped quotation with deliverables, exclusions, assumptions, price and timeline.
12. Owner approves pricing and contractual terms.
13. Deal is marked won only after acceptance and verified payment evidence.
14. BEACON reports actual outcomes; never present targets as guarantees.

## Phases and exit criteria

### Phase 1 — Foundation
Dashboard shell, repository, CI, Worker health endpoint, D1 schema, scoring and fail-closed permission gate.
Exit: clean install, typecheck, tests and build pass. Outbound remains disabled.

### Phase 2 — Identity and access
Cloudflare Access identity, D1 membership records, first-owner bootstrap, role-based API authorization, same-origin write checks and audit events. Passwords and second session cookies are not stored by this application.
Exit: requests without a Cloudflare Access identity receive 401; authenticated identities without an active D1 membership receive 403; owner/admin/operator/viewer capabilities are enforced server-side.

### Phase 3 — CRM and services
Lead CRUD, deduplication, client profile, source provenance, service packages, pricing and pipeline.
Exit: owner can manually add and manage a prospect without AI.

### Phase 4 — Agent/task engine
One scheduler, idempotent task queue, retries, time windows, usage quotas, pause/resume and run logs.
Exit: dry-run jobs execute once, survive retries and can be cancelled.

### Phase 5 — Discovery and research
Approved source registry, permitted adapters, timestamps, provenance, redaction and research notes.
Exit: every record is attributable and disallowed sources are blocked.

### Phase 6 — Conversation and outreach
Drafts, AI disclosure, approval queue, inbound inbox, opt-outs and channel-specific gates.
Exit: no outbound send without valid evidence and owner approval.

### Phase 7 — Proposal and conversion
Templates, pricing boundaries, meetings, acceptance and payment verification.
Exit: full sandbox simulation from lead to paid-deal state passes.

### Phase 8 — Controlled pilot
Small cohort, manual source verification, human-reviewed contact where lawful, daily reviews.
Exit: one genuine paying customer, accepted scope and independently verified payment.

## First-sale pilot

Start with 20–30 researched Karachi restaurants/cafes. This is a discovery target, not a promise that all are contactable. Prioritize referrals, explicit enquiries, opted-in contacts and other lawful permitted channels. Do not scrape or bulk-message simply because an address is public.

Offer hypothesis: responsive website, digital menu, gallery, location and contact CTA, basic SEO metadata and analytics-ready structure.

A PKR 35,000–55,000 price range is only a draft hypothesis until delivery costs and exact inclusions are validated. No agent may set final prices, negotiate below owner floor or commit to work outside the approved scope.

## First-sale definition

- Real business and verified decision-maker.
- Proposal matches documented deliverables and exclusions.
- Customer acceptance retained.
- Payment independently verified; verbal promise or invoice alone is not a sale.
- Delivery owner and onboarding steps assigned.
- Keep only necessary customer data with restricted access.

## Time estimate

A tested MVP is estimated at 20–29 working days once a stable build environment and required account access exist. Customer acquisition may take longer; first-sale timing and revenue are not guaranteed.