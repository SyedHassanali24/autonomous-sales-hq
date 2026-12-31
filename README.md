# Brandwala Digital Studio — Sales HQ

**Agency:** Brandwala Digital Studio  
**Agency tagline:** Technology that moves your business forward.  
**Platform:** Autonomous Sales HQ  
**Platform tagline:** Your AI-powered growth desk.  
**Repository:** autonomous-sales-hq

A free-first, human-supervised sales operations platform for a small digital agency. It is designed to discover opportunities through permitted sources, research business needs, qualify leads, prepare transparent outreach, manage conversations and follow-ups, build scoped proposals, and track the first verified paid sale.

> **Verified release status — 31 December 2026:** PR [#30](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) is **Ready for Review, open, mergeable and unmerged**. The candidate includes an Owner/Admin-only Client Journey Studio with an eight-step intake preview, copyable discovery brief and rule-based service/deliverables suggestion. Project Status tracks 23 items: **12 implemented, 4 partial and 7 remaining**. Application checkpoint `972d682` passed exact-candidate CI [#529248](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/52924817971): **83/83 test files, 707/707 tests, zero dependency vulnerabilities**, Worker type-check and build. This run includes the extracted `src/shared/clientJourney.ts` helper and six unit tests. A later status-label-only app commit and documentation updates followed; a fresh run is being checked for the final candidate head. The prototype is internal-only, browser-memory-only and does not contact clients, persist data, call an AI provider or write to CRM. Current candidate is not deployed to Preview. Independent human review, Owner branch-protection verification and browser QA remain outstanding. Production migrations 0010/0011 remain unapplied; all agents and outbound activity remain paused.

> **Native isolated Preview:** Worker `autonomous-sales-hq`, Preview `harbour-table-demo` (Preview ID `c2125407bcb34ffc87372dca4f1154bc`), stable URL https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev. Latest deployment #11 (ID `f6f11c8b-7032-4a02-9b07-043a665a5b29`) still runs older source `aa5721d64a281b3ac19bd461c5965cad12c80c8d`, not current PR #30's Worker runtime candidate. Preview uses `APP_ENV=preview`, isolated Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`, a separate Access audience and Preview-only rate-limit namespaces. Preview D1 has migrations 0001–0011; Production D1 remains at 0001–0009. Both health probes use the mounted `/api/health` route. The latest successful CI is not a deployment or a browser QA result.

## Locked decisions
- Completely separate from AFSANA. No AFSANA repository, Worker or database is modified.
- Agency: Brandwala Digital Studio, founded by Syed Hassan Ali. Initial market: Karachi, Pakistan; first niche: independent restaurants and cafes.
- First offer hypothesis: Restaurant Digital Starter — responsive site, menu, gallery, location and enquiry route. Exact scope and price require owner approval.
- Ten role-based workflows: ORBIT, SCOUT, LENS, SIGNAL, ECHO, RELAY, CLOSER, PULSE, STUDIO and BEACON.
- One lightweight orchestrator; not ten always-on AI workers.
- Default mode: Assisted; all agents disabled and outbound globally paused.
- Cloudflare Workers + Static Assets, D1, React, TypeScript, Vite and Hono.
- Authentication uses Cloudflare Access identity plus D1 membership/RBAC. This app stores no passwords.

## Implemented foundation
- Dashboard: Overview, Leads & CRM, Services, Team, Compliance/source registry.
- CRM: business create/search/update, contacts, source records, lead scores and activity history.
- Customer discovery: interaction records capture decision-maker, customer-stated need, requested scope, timeline, optional budget, explicit proposal request and evidence.
- Permission governance: channel-matched evidence, owner-only grant, Owner/Admin withdrawal. Recording evidence never sends a message.
- Source registry: owner-reviewed terms, access method, quotas, under-review/approved/blocked states. New sources are not automated by default.
- Services: draft-first catalog and package definitions. Only owner may activate a service or publish a package.
- Proposal Desk: discovery-gated internal drafts, owner approval note, scope/exclusions/assumptions/payment terms and tax-treatment note. Proposals are not emailed, messaged, exported or shared by the app.
- First-sale integrity: accepted project remains pending payment; only owner-verified payment evidence makes it Won and counts as revenue.
- Overview metrics count revenue only from Won deals with verified payment status.

## Database and status

- Dedicated Preview D1: `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`). Production D1 is separate: `autonomous-sales-hq` (`dfbfb388-1e4a-454c-975f-9d66e3dc8428`).
- Read-only migration-ledger audit on 29 December 2026 confirms Preview migrations `0001`–`0011` are applied. Migration `0011_scout_overpass_adapter` was applied on 26 December; its recorded checksum `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e` exactly matches the repository migration file.
- The same read-only audit confirms Production migrations `0001`–`0009` only. Migrations `0010` and `0011` are **not applied in Production**; Production schema changes require a separate explicit review and approval.
- The Preview `source_registry` contains the OpenStreetMap via Private.coffee Overpass source in `approved` state **for manual-only research reference**. `automation_allowed=0`, `adapter_id=NULL`, and `adapter_enabled=0`; approval of the source terms does not authorize automated collection or customer contact.
- Preview SCOUT adapter storage is present but unused: `scout_adapter_runs=0`, `scout_candidates=0`, and `scout_source_daily_usage=0`. No provider request or candidate discovery is claimed.
- The Preview BEACON snapshot on 29 December found zero CRM businesses, zero discovery records, no proposal/deal rows, and zero active services/packages at the time of the snapshot. No first sale is verified.
- Preview task ledger contains exactly one `beacon_snapshot` task in `succeeded` state, with one matching successful `agent_runs` record. There are no queued or running tasks.
- All ten agents in Preview are `enabled=0` and `status=paused`; `agents_globally_paused=true` and `outbound_globally_paused=true`. Production read-only verification also confirms all ten agents paused, both global pause flags true, and zero tasks.
- The BEACON task and run rows are internal execution/audit lifecycle records. The snapshot itself reads CRM, discovery, proposal, deal, agent, service and agency-profile data; it does not mutate those business records, call AI, access external sources or contact customers.
- All database checks in this section were read-only and reported `rows_written=0`. No Production D1 migration or write was performed for this Preview acceptance.
- Customer discovery and channel-specific permission must be real and recorded. Public contact details are not consent.
- No customer payment evidence should be counted unless independently verified.

## Current implementation limits

The ten role handlers are bounded, deterministic internal workflows/readiness checks—not ten autonomous AI agents. No LLM/provider integration, automatic external prospect discovery, inbox connector or outbound email/WhatsApp sender is active. LENS can inspect an Owner-selected approved public page; it is not an automatic website crawler. The latest hostname hardening is code-only and has not been exercised against live Preview DNS. A Cloudflare Workers AI provider candidate and its default-off, usage/privacy gates are documented in [the agent capability roadmap](docs/AGENT_CAPABILITY_DELIVERY_ROADMAP.md); no AI binding or inference call is enabled. ECHO can prepare internal drafts only. All agents and outbound remain paused until separately reviewed and approved.

## First verified sale workflow

See [the Client-First AI Agency Blueprint](docs/CLIENT_FIRST_AI_AGENCY_BLUEPRINT.md) for the proposed simple client journey, Business Transformation Studio, specialist handoffs, approval gates and staged A-to-Z delivery plan. These are proposed capabilities, not claims about the current release.

See [planning/FIRST_SALE_PLAYBOOK.md](planning/FIRST_SALE_PLAYBOOK.md) for the owner checklist, discovery questions, CRM evidence rules, qualification criteria, offer approval, proposal limitations, acceptance, payment verification and delivery handover.

Before activating the Restaurant Digital Starter, complete [planning/RESTAURANT_OFFER_APPROVAL_CHECKLIST.md](planning/RESTAURANT_OFFER_APPROVAL_CHECKLIST.md). The current PKR 45,000 / 10–14 working-day values are planning placeholders only, not an approved quote or delivery commitment.

## Stack
- Node.js 22.23.0 or later.
- React 19, Vite 8, TypeScript and Hono.
- Cloudflare CLI (cf), cloudflare.config.ts and D1 binding DB.
- Cloudflare Access One-time PIN email identity provider; 12-hour organization session.

## Local development
```bash
npm install
npm run dev
```

## Checks
```bash
npm run typecheck
npm test
npm run build
```

## Deployment
See docs/DEPLOYMENT.md. Production URL: https://autonomous-sales-hq.eastwala12.workers.dev/. The manual/CI Cloudflare deploy workflow uses the GitHub Actions secret `CLOUDFLARE_API_TOKEN`; never put the token in Git or chat. Cloudflare Access protects the private workspace using the owner's approved sign-in identity.

## Safety boundaries
- Private APIs fail closed without a Cloudflare Access identity and active D1 membership.
- No secrets, customer records, private messages or raw lead lists in this public repository.
- Public contact details do not constitute marketing consent.
- No external outbound sender is connected or enabled. ECHO drafts are internal-only; any future send must check channel permission, suppression, platform policy and owner approval.
- AI assistants disclose that they are AI and never impersonate human employees.
- A sale is counted only after accepted scope and independently verified payment.
