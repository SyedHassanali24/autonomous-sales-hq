# Brandwala Digital Studio — Sales HQ

**Agency:** Brandwala Digital Studio  
**Agency tagline:** Technology that moves your business forward.  
**Platform:** Autonomous Sales HQ  
**Platform tagline:** Your AI-powered growth desk.  
**Repository:** autonomous-sales-hq

A free-first, human-supervised sales operations platform for a small digital agency. It is designed to discover opportunities through permitted sources, research business needs, qualify leads, prepare transparent outreach, manage conversations and follow-ups, build scoped proposals, and track the first verified paid sale.

> **Verified release status — 25 December 2026:** PR [#30](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) remains Draft, open and unmerged. The last fully CI-verified PR head before this documentation-only status refresh was `682a4fb3c2c4851f9158943f94dcb31f65e2075e`; [CI #1443](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51759458925) completed successfully on that exact SHA: **80/80 test files and 680/680 tests**, `npm audit --audit-level=high` found **0 vulnerabilities**, and TypeScript/Worker type generation plus the Cloudflare Worker build passed. Production and Preview health probes use the mounted `/api/health` route; the Owner Preview QA checklist uses the same path. Formal human PR reviews: **0**; requested reviewers: **0**. The candidate is not deployed to Preview or Production. Preview #7 still runs older source `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a`; Production remains on its existing deployment. This follow-up changes release documentation only; its own exact-head CI must pass before any release decision. No Preview/Production deployment, D1 migration, Access write, merge, agent activation or outbound activity has been performed.

> **Native Preview exists:** `harbour-table-demo` (Preview ID `c2125407bcb34ffc87372dca4f1154bc`) on Worker `autonomous-sales-hq`; stable URL `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`. Latest deployment #7 uses older source `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a`; the current PR #30 candidate is not deployed. Deployment #7 uses dedicated Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`, `APP_ENV=preview`, a separate Access audience and isolated rate-limit namespaces. The Access app has one Owner-only Allow policy; real browser Owner login/non-owner denial remain untested.

> Preview D1 ledger is 0001–0010; Production D1 is 0001–0009. Migration 0011 and its SCOUT tables/adapter columns are absent in both. Preview `proposals.tax_evidence_ref` is `TEXT NOT NULL DEFAULT ''`. Preview read-only counts: businesses, contacts, permissions, discovery records, deals, proposals and tasks are zero; members is one. Every D1 query reported `rows_written=0`. Ten role handlers remain paused/disabled, task rows are zero, both global pauses are true and automation remains assisted. No first sale is verified.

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
- Dedicated D1 database: autonomous-sales-hq, APAC.
- Migrations 0001–0011 are in the repository. The latest 23 December read-only audit found Preview D1 at 0001–0010 and Production D1 at 0001–0009. Migration 0011 is **not applied** in either environment; Preview migration 0011 requires separate explicit Owner approval. Production migration 0010/0011 require separate Production approvals.
- Preview D1 `proposals.tax_evidence_ref` is verified as `TEXT NOT NULL DEFAULT ''`; its migration 0010 checksum matches the repository artifact. Do not replay migrations 0002–0010.
- Production D1 read-only baseline on 23 December: five businesses and five contacts; zero contact-permission records, discovery records, conversations, proposals or deals. There is no verified first sale.
- All ten roles are seeded and paused; zero are enabled, there are zero task rows, global agent/outbound pauses are true and automation mode is assisted.
- Read-only Preview D1 verification on 23 December confirmed ledger 0001–0010, ten roles, zero enabled roles, both global pauses true, assisted mode and zero task rows. Native Preview deployment #7 is present, but runs older source `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a`; the current PR #30 candidate has not yet been deployed there.
- The native Harbour Table Preview currently runs older deployment #7 source `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a`, not the current PR #30 candidate. Do not treat its URL as evidence that the latest candidate is deployed. Production and Preview code releases are distinct.
- Customer discovery and channel-specific permission must be real and recorded. Public contact details are not consent.
- No customer payment evidence should be counted unless independently verified.

## Current implementation limits

The ten role handlers are bounded, deterministic internal workflows/readiness checks—not ten autonomous AI agents. No LLM/provider integration, automatic external prospect discovery, inbox connector or outbound email/WhatsApp sender is active. LENS can inspect an Owner-selected approved public page; it is not an automatic website crawler. The latest hostname hardening is code-only and has not been exercised against live Preview DNS. A Cloudflare Workers AI provider candidate and its default-off, usage/privacy gates are documented in [the agent capability roadmap](docs/AGENT_CAPABILITY_DELIVERY_ROADMAP.md); no AI binding or inference call is enabled. ECHO can prepare internal drafts only. All agents and outbound remain paused until separately reviewed and approved.

## First verified sale workflow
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
