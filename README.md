# Brandwala Digital Studio — Sales HQ

**Agency:** Brandwala Digital Studio  
**Agency tagline:** Technology that moves your business forward.  
**Platform:** Autonomous Sales HQ  
**Platform tagline:** Your AI-powered growth desk.  
**Repository:** autonomous-sales-hq

A free-first, human-supervised sales operations platform for a small digital agency. It is designed to discover opportunities through permitted sources, research business needs, qualify leads, prepare transparent outreach, manage conversations and follow-ups, build scoped proposals, and track the first verified paid sale.

> **Verified release status — 22 December 2026:** The live Cloudflare Worker is an earlier Production deployment, not the current integrated candidate. PR #30 is open, Draft and unmerged. The last application-code candidate commit `9bdc5f5ddb5076d26c2ef1d64e3b92defe63d30f` passed exact-head CI #1063: **72/72 test files and 506/506 tests**, high/critical dependency audit reported **0 vulnerabilities**, and Worker type-check/build passed ([run](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50969423203)). Subsequent PR-branch updates are documentation-only; see the live PR for the current branch head and its exact-head CI check. This is source/build validation only, not a deployment. The integrated candidate has not been deployed to Preview. Production and Preview databases are separate; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the current schema and release gates.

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
- Migrations 0001–0010 are in the repository. As of 22 December 2026, Preview D1 has all ten migrations and the verified `0010_proposal_tax_evidence` checksum; Production D1 has migrations 0001–0009 only. Migration 0010 has **not** been applied to Production.
- Production D1 read-only audit on 22 December: five businesses and five contacts; zero contact-permission records, discovery records, conversations, proposals or deals. There is no verified first sale.
- All ten agents are seeded and paused; zero are enabled, there are zero task rows, global agent/outbound pauses are true and automation mode is assisted.
- The integrated PR #30 Worker has not yet been deployed to isolated Preview. The currently existing Harbour Table Preview is an older demo build, not this candidate.
- Customer discovery and channel-specific permission must be real and recorded. Public contact details are not consent.
- No customer payment evidence should be counted unless independently verified.

## Current implementation limits

The ten role handlers are bounded, deterministic internal workflows/readiness checks—not ten autonomous AI agents. No LLM/provider integration, automatic external prospect discovery, live website research adapter, inbox connector or outbound email/WhatsApp sender is active. ECHO can prepare internal drafts only. All agents and outbound remain paused until separately reviewed and approved.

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
