# Brandwala Digital Studio — Sales HQ

**Agency:** Brandwala Digital Studio  
**Agency tagline:** Technology that moves your business forward.  
**Platform:** Autonomous Sales HQ  
**Platform tagline:** Your AI-powered growth desk.  
**Repository:** autonomous-sales-hq

A free-first, human-supervised sales operations platform for a small digital agency. It is designed to discover opportunities through permitted sources, research business needs, qualify leads, prepare transparent outreach, manage conversations and follow-ups, build scoped proposals, and track the first verified paid sale.

> Production Worker remains deployed behind Cloudflare Access. PR #33 has merged to main and the Production deploy workflow is now manual-only and owner-gated. The integrated PR #30 application candidate remains Draft/unmerged; it has not been deployed to the isolated Preview. All ten agents remain disabled and global outbound remains paused.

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
- Migrations 0001–0010 are in the repository. Production D1 has 0001–0009 only; Preview D1 has 0001–0010, including proposal tax evidence. The Preview migration is not approved for Production.
- All ten agents are seeded but paused; no outbound automation is active.
- Five base service categories and the Restaurant Digital Starter package remain drafts; no package is published.
- Latest read-only Production D1 audit on 2026-12-21: five business prospects and five contacts; zero active contact permissions, discoveries, conversations, proposals, deals, active services or packages.
- Customer discovery and channel-specific permission must be real and recorded. Public contact details are not consent.
- No customer payment evidence should be counted unless independently verified.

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

## Current release status — 21 December 2026

- Main commit: b50a9ca15d54f700f59e285a9a2fe421b2a01283.
- PR #33 is merged; Production deployment is manual-only and owner/schema gated. No Production release was performed by the PR #33 merge.
- PR #30 remains Draft and unmerged at 0fb4fc40deb319573170e899d988c7940b5d55e4; exact-head CI passed 72/72 test files and 506/506 tests, typecheck, Worker build and dependency audit (0 vulnerabilities).
- Integrated Preview has not yet been deployed. A previous owner-dispatched Preview run failed its read-only D1 API preflight with HTTP 403. The workflow now logs Cloudflare's actual error response and identifies the D1 Read permission/scope requirement.
- GitHub currently reports main as unprotected; configure branch protection and required CI in repository Settings → Branches before relying on merge enforcement.

## Deployment
See docs/DEPLOYMENT.md. Production URL: https://autonomous-sales-hq.eastwala12.workers.dev/. The manual/CI Cloudflare deploy workflow uses the GitHub Actions secret `CLOUDFLARE_API_TOKEN`; never put the token in Git or chat. Cloudflare Access protects the private workspace using the owner's approved sign-in identity.

## Safety boundaries
- Private APIs fail closed without a Cloudflare Access identity and active D1 membership.
- No secrets, customer records, private messages or raw lead lists in this public repository.
- Public contact details do not constitute marketing consent.
- Outbound is not implemented/enabled; future sends must check channel permission, suppression, platform policy and owner approval.
- AI assistants disclose that they are AI and never impersonate human employees.
- A sale is counted only after accepted scope and independently verified payment.
