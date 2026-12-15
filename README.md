# Autonomous Sales HQ

**Repository:** autonomous-sales-hq  
**Tagline:** Your AI-powered growth desk.

A free-first, human-supervised sales operations platform for a small digital agency. It is designed to discover opportunities through permitted sources, research business needs, qualify leads, prepare transparent outreach, manage conversations and follow-ups, build scoped proposals, and track the first verified paid sale.

> Phase 1–3 foundation is in source and CI-tested. Dedicated D1 schema is applied. The Worker is not yet deployed. Cloudflare Access organization/provider are configured, but the Worker-specific Access application and exact owner Allow policy are pending. Agents remain disabled and outbound remains paused.

## Locked decisions
- Completely separate from AFSANA. No AFSANA repository, Worker or database is modified.
- Initial market: Karachi, Pakistan; first niche: independent restaurants and cafes.
- First offer hypothesis: Restaurant Digital Starter — responsive site, menu, gallery, location and enquiry route. Exact scope and price require owner approval.
- Ten role-based workflows: ORBIT, SCOUT, LENS, SIGNAL, ECHO, RELAY, CLOSER, PULSE, STUDIO and BEACON.
- One lightweight orchestrator; not ten always-on AI workers.
- Default mode: Assisted; all agents disabled and outbound globally paused.
- Cloudflare Workers + Static Assets, D1, React, TypeScript, Vite and Hono.
- Authentication uses Cloudflare Access identity plus D1 membership/RBAC. This app stores no passwords.

## Implemented foundation
- Dashboard: Overview, Leads & CRM, Services, Team, Compliance/source registry.
- CRM: business create/search/update, contacts, source records, lead scores and activity history.
- Permission governance: channel-matched evidence, owner-only grant, Owner/Admin withdrawal. Recording evidence never sends a message.
- Source registry: owner-reviewed terms, access method, quotas, under-review/approved/blocked states. New sources are not automated by default.
- Services: draft-first catalog and package definitions. Only owner may activate a service or publish a package.
- First-sale integrity: accepted project remains pending payment; only owner-verified payment evidence makes it Won and counts as revenue.
- Overview metrics count revenue only from Won deals with verified payment status.

## Database and status
- Dedicated D1 database: autonomous-sales-hq, APAC.
- Migrations 0001–0005 applied and recorded. Current schema includes CRM, membership, source registry, deals and service packages.
- All ten agents are seeded but disabled.
- Five base service categories exist as drafts; no package is published.
- No live leads, contacts, customer payment evidence or outbound message records have been added.
- GitHub Actions CI: latest verified build at commit 0c811d7.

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
See docs/DEPLOYMENT.md. The manual Cloudflare deploy workflow requires the GitHub Actions secret CLOUDFLARE_API_TOKEN. Never put the token in Git or chat. After deployment, protect the Worker with Cloudflare Access using the owner's exact sign-in email.

## Safety boundaries
- Private APIs fail closed without a Cloudflare Access identity and active D1 membership.
- No secrets, customer records, private messages or raw lead lists in this public repository.
- Public contact details do not constitute marketing consent.
- Outbound is not implemented/enabled; future sends must check channel permission, suppression, platform policy and owner approval.
- AI assistants disclose that they are AI and never impersonate human employees.
- A sale is counted only after accepted scope and independently verified payment.