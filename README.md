# Brandwala Digital Studio — Sales HQ

**Agency:** Brandwala Digital Studio  
**Agency tagline:** Technology that moves your business forward.  
**Platform:** Autonomous Sales HQ  
**Platform tagline:** Your AI-powered growth desk.  
**Repository:** autonomous-sales-hq

A free-first, human-supervised sales operations platform for a small digital agency. It is designed to discover opportunities through permitted sources, research business needs, qualify leads, prepare transparent outreach, manage conversations and follow-ups, build scoped proposals, and track the first verified paid sale.

> **Verified release status — 23 December 2026:** The live Cloudflare Production Worker remains on the earlier 18 December deployment/version `b35eb0f9-bf8f-4d49-8292-704e770ee878`, not the current integrated candidate. PR #30 is still Draft, open and unmerged. The most recently completed code/test baseline `b5422f715da876b6b1f0a92660f27b418c849ab5` passed exact-head CI [#1273](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51267562029): **79/79 test files and 582/582 tests**, zero dependency vulnerabilities, TypeScript/Worker checks and Cloudflare build all passed. Later documentation-only release-status syncs are tracked on the live PR; always re-fetch its exact head and latest CI before any release action. CI validates source only; it does not deploy, migrate a database or verify the live Cloudflare token. The integrated candidate has not been deployed to Preview.

Preview D1's latest verified read-only ledger is 0001–0010; Production is 0001–0009. Migration 0011 and its SCOUT tables are absent from both. The 10 seeded roles remain disabled/paused, task rows are zero, global agent and outbound pauses are true, and automation mode is assisted. There is no verified first sale.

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
- All ten roles are seeded and paused; zero are enabled, there are zero task rows, global agent/outbound pauses are true and automation mode is assisted.
- Read-only Preview D1 verification on 22 December confirmed all ten migrations, ten roles, zero non-paused enabled roles, both global pauses true, assisted mode and zero task rows. This is only a D1 state check; the integrated PR #30 Worker has not yet been deployed to isolated Preview.
- The currently existing Harbour Table Preview is an older demo build, not this candidate. Production and Preview Worker code should not be considered the same release.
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
