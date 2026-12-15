# Autonomous Sales HQ — Master Roadmap

## Identity and locked decisions
- Product: Autonomous Sales HQ; repository: autonomous-sales-hq.
- Tagline: Your AI-powered growth desk.
- Theme: midnight navy, slate, electric violet, cyan and restrained success green.
- First market: Karachi, Pakistan; first niche: independent restaurants and cafes.
- First offer hypothesis: Restaurant Digital Starter. Scope and pricing remain owner-approved.
- Default mode: Assisted. All agents disabled; global outbound pause enabled.
- AI must disclose itself and must never impersonate a human employee.

## Agent roster
| Agent | Responsibility |
|---|---|
| ORBIT | Central manager and task coordinator |
| SCOUT | Lead discovery from approved sources |
| LENS | Public business research |
| SIGNAL | Explainable 0–100 lead qualification |
| ECHO | Transparent personalized outreach drafts |
| RELAY | Inbound conversations and handover |
| CLOSER | Qualification and sales support |
| PULSE | Permission-aware follow-up task tracking |
| STUDIO | Scoped proposals and quotations |
| BEACON | Funnel and verified-revenue analytics |

One lightweight orchestrator will run bounded workflows, not ten always-on AI models.

## Current end-to-end sales workflow
1. Owner configures agency identity, service scope, pricing floors, working hours and timezone.
2. Owner registers candidate data sources. All new sources begin under review with automation disabled.
3. Owner reviews the source's terms and access method. Automated discovery is only eligible for an approved documented API with an HTTPS terms URL and explicit automation approval.
4. SCOUT creates business records with source URL and observation timestamp once a permitted adapter exists.
5. LENS writes factual research notes; SIGNAL records an explainable score.
6. ECHO prepares an AI-disclosed message draft tied to an observed business need. No message is sent by the current foundation.
7. Owner reviews identity, source terms, channel permission, suppression and message before any future send.
8. RELAY handles inbound replies and offers human handover.
9. STUDIO prepares scope, exclusions, delivery assumptions and price from approved service packages.
10. Owner records the customer's accepted-scope reference. The deal remains pending payment.
11. Only the owner can record payment evidence and paid date. The API then marks the deal Won and the overview counts its revenue.
12. BEACON reports actual leads, conversion stages and owner-verified revenue; targets are never presented as guarantees.

## Completed implementation phases
### Phase 1 — Foundation
Repository, CI, dark responsive dashboard shell, Cloudflare Worker scaffold, D1 schema, scoring and fail-closed permission helper.
Exit: GitHub CI install/typecheck/tests/build pass.

### Phase 2 — Identity and access
Cloudflare Access identity, D1 membership, first-owner bootstrap, owner/admin/operator/viewer RBAC, audit events and CRM/service APIs. No in-app password storage.
Exit: requests without Access identity receive 401; nonmembers receive 403; roles are enforced server-side.

### Phase 3 — CRM, services and first-sale integrity
Business CRUD, contacts, source provenance, explicit permission evidence/withdrawal, scoring, owner-reviewed source registry, source domain matching, service packages, accepted deal recording, owner-verified payment, dashboard revenue metrics.
Exit: an owner can manually manage a prospect and service package, create an accepted deal, and only count revenue after payment verification. This phase does not perform outbound marketing or automated lead discovery.

## Remaining phases
### Phase 4 — Agent and task engine
One scheduler, task queue, idempotency keys, lease/retry rules, bounded invocations, Asia/Karachi schedule display with UTC storage, daily quotas, cancellation and STOP ALL.
Exit: dry-run tasks execute once, handle retries safely and can be cancelled. No external sends.

### Phase 5 — Approved lead discovery
Build one source adapter only after the owner has approved a source and its terms. Start with a low-rate, dry-run workflow, timestamps, provenance, deduplication and review queue.
Exit: every lead is attributable, source use is within its limits, and blocked sources cannot be called.

### Phase 6 — Research and qualification
Website research, digital opportunity report, source evidence, weighted scoring, duplicate checks and contact permission review.
Exit: manually reviewable research records with explanations; no assumption of intent to buy.

### Phase 7 — Conversations and permitted outreach
Inbound inbox, AI disclosure, approved templates, channel-specific permission checks, opt-out/suppression, owner review queue, rate limits and human handover.
Exit: every send requires current evidence and explicit approval; no bulk unsolicited campaigns.

### Phase 8 — Proposals and onboarding
Proposal templates tied to active service packages, delivery terms, customer acceptance reference, project handover and status tracking.
Exit: sandbox test from qualified lead to accepted deal works.

### Phase 9 — Controlled first-sale pilot
One small Karachi restaurant cohort. Manual review of each lead, source and contact permission; owner-reviewed messages; daily funnel analysis.
Exit: one real customer, accepted scope and independently verified payment. No sales date or conversion rate is guaranteed.

## First-sale pilot assumptions
- Research target: 20–30 Karachi restaurants/cafes, not a guarantee that all are contactable.
- Offer hypothesis: responsive website, menu, gallery, location/contact CTA, basic metadata and analytics-ready structure.
- PKR 35,000–55,000 was discussed only as a price hypothesis. Validate delivery cost, exact inclusions, exclusions and support before publishing any price.
- Prioritize referrals, inbound enquiries and channels with documented permission. A public phone/email address is not automatic marketing consent.

## Free-first operating model
Cloudflare Workers + D1 + Access Free where eligible; no R2 dependency; no mandatory paid AI API; no paid lead database in the MVP. Third-party messaging/search APIs may have charges or restrictions and remain disabled unless separately reviewed.

## Definition of first sale
- A real customer and decision-maker are identified.
- The accepted proposal states deliverables, exclusions, price, timeline and payment terms.
- Customer acceptance reference is retained.
- The owner independently verifies payment evidence and paid date.
- Only then is the deal marked Won and revenue included in metrics.
- Delivery owner and onboarding checklist are assigned.