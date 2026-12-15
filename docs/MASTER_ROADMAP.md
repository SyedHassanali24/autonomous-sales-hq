# Autonomous Sales HQ — Master Roadmap

## Identity and locked decisions
- Product: Autonomous Sales HQ; repository: autonomous-sales-hq.
- Agency: Brandwala Digital Studio.
- Agency tagline: Technology that moves your business forward.
- Founder: Syed Hassan Ali, Founder & CEO.
- Autonomous Sales HQ is the internal sales-operations platform; Brandwala Digital Studio is the customer-facing agency brand.
- Tagline: Your AI-powered growth desk.
- Theme: midnight navy, slate, electric violet, cyan and restrained success green.
- Initial market: Karachi, Pakistan; first niche: independent restaurants and cafes.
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

One lightweight orchestrator coordinates bounded workflows; there are not ten always-on AI processes.

## Current sales journey
1. Owner configures agency identity, service scope, pricing floors, working hours and timezone.
2. Owner registers candidate data sources. New sources start under review with automation disabled.
3. Owner reviews the source terms and access method. Automated discovery is only eligible for an approved documented API with HTTPS terms and explicit automation approval.
4. SCOUT creates business records with source URL and observation timestamp once a permitted adapter exists.
5. LENS writes factual research notes; SIGNAL records explainable lead scores.
6. ECHO prepares an AI-disclosed message draft tied to an observed business need. No message is sent by the current foundation.
7. Owner reviews identity, source terms, channel permission, suppression and message before future sends.
8. RELAY handles replies and human handovers.
9. STUDIO prepares scope, exclusions, delivery assumptions and price from approved service packages.
10. Owner records the customer's accepted-scope reference. The deal remains pending payment.
11. Only the owner can record payment evidence and paid date. The API then marks the deal Won and the overview counts its revenue.
12. BEACON reports actual leads, conversion stages and owner-verified revenue; targets are never guarantees.

## Completed implementation phases
### Phase 1 — Foundation
Repository, CI, dashboard shell, Cloudflare Worker scaffold, D1 schema, scoring and permission helper.
Exit: GitHub CI install/typecheck/tests/build pass.

### Phase 2 — Identity and access
Cloudflare Access identity, D1 membership, first-owner bootstrap, RBAC, audit events and CRM/service APIs. No in-app password storage.
Exit: no Access identity gets 401; nonmembers get 403; server-side roles enforced.

### Phase 3 — CRM, services and first-sale integrity
Business CRUD, contacts, source provenance, permission evidence/withdrawal, weighted scoring, owner-reviewed source registry, service packages, accepted deal recording and owner-verified payment.
Exit: manually manage a prospect, scope an offer and count revenue only after verified payment.

### Phase 4 — Agent scheduler and task engine (dry-run)
One Cron trigger every 15 minutes UTC; per-agent Asia/Karachi default wake times; daily idempotent task creation; bounded claim leases; retry backoff; run logs; owner-only agent control; global STOP ALL/resume. Only internal dry-run tasks are executable.
Exit: one enabled test agent can create one daily dry-run task, complete it once, respect retry/lease handling, and stop globally without outbound activity.

## Remaining phases
### Phase 5 — Approved lead discovery
One data source adapter after owner review of source terms and permitted use. Begin with dry-run discovery, timestamps, provenance, quotas, deduplication and review queue.
Exit: every lead is attributable and disallowed sources are blocked.

### Phase 6 — Research and qualification
Website research, digital opportunity report, evidence review, scoring, structured customer-discovery records and contact-permission review. The CRM records meeting date/type, decision-maker status, customer-confirmed need, requested scope, timeline, budget context, explicit proposal request evidence and next step. Logging a discovery record never sends a message, creates a proposal or grants general marketing consent.
Exit: source-backed research plus an auditable, manually reviewable customer-discovery record; no assumption of intent to buy.

### Phase 7 — Conversations and permitted outreach
Inbound inbox, AI disclosure, approved templates, channel permission checks, opt-out/suppression, owner review queue, quotas and human handover.
Exit: every send requires current evidence and owner approval.

### Phase 8 — Proposals and onboarding
Owner-reviewed proposal desk. A proposal draft requires a saved discovery record where a confirmed decision-maker explicitly requested a proposal, plus an active service package linked to an active service. The draft snapshots scope, exclusions, assumptions, payment terms, delivery range, package price and a tax-treatment note. Only the owner can internally approve; approval never sends, shares or notifies a customer. Accepted scope is linked to a pending-payment deal; handover follows verified payment.
Exit: complete path from explicit customer request to owner-approved internal proposal, documented customer acceptance and pending-payment deal; no automatic sending.

### Phase 9 — Controlled first-sale pilot
Small Karachi restaurant cohort, owner-reviewed research and permitted conversations.
Exit: one real customer, accepted scope and independently verified payment. No sale date or conversion rate is guaranteed.

## Definition of first sale
A real business and decision-maker; an accepted scope with deliverables, exclusions, price and schedule; retained acceptance reference; independently verified payment; delivery owner and onboarding checklist. Only then mark the deal Won.