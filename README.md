# Brandwala Digital Studio — Sales HQ

**Agency:** Brandwala Digital Studio  
**Agency tagline:** Technology that moves your business forward.  
**Platform:** Autonomous Sales HQ  
**Platform tagline:** Your AI-powered growth desk.  
**Repository:** autonomous-sales-hq

A free-first, human-supervised sales operations platform for a small digital agency. It is designed to discover opportunities through permitted sources, research business needs, qualify leads, prepare transparent outreach, manage conversations and follow-ups, build scoped proposals, and track the first verified paid sale.

> The Cloudflare Worker is deployed and protected by Cloudflare Access. The Static Assets identity fallback was fixed and deployed on 2026-12-15. CI and the deployment workflow passed for main commit `8f564671463293eb431fcc401fd2569c7f2dc383`. Agents remain disabled and global outbound remains paused.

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
- Migrations 0001–0009 are in the repository; migration 0007 manual CSV intake, 0008 customer discovery and 0009 owner-reviewed proposals are applied/verified on 2026-12-15.
- All ten agents are seeded but paused; no outbound automation is active.
- Five base service categories and the Restaurant Digital Starter package remain drafts; no package is published.
- Live D1 audit on 2026-12-15: five business prospects; zero discovery records, contact-permission records, conversations, proposals or deals.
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

## Deployment
See docs/DEPLOYMENT.md. Production URL: https://autonomous-sales-hq.eastwala12.workers.dev/. The manual/CI Cloudflare deploy workflow uses the GitHub Actions secret `CLOUDFLARE_API_TOKEN`; never put the token in Git or chat. Cloudflare Access protects the private workspace using the owner's approved sign-in identity.

## Safety boundaries
- Private APIs fail closed without a Cloudflare Access identity and active D1 membership.
- No secrets, customer records, private messages or raw lead lists in this public repository.
- Public contact details do not constitute marketing consent.
- Outbound is not implemented/enabled; future sends must check channel permission, suppression, platform policy and owner approval.
- AI assistants disclose that they are AI and never impersonate human employees.
- A sale is counted only after accepted scope and independently verified payment.
