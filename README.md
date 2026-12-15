# Autonomous Sales HQ

**Repository:** autonomous-sales-hq  
**Tagline:** Your AI-powered growth desk.

A free-first, human-supervised sales operations platform for a digital agency. It discovers opportunities through permitted sources, researches service needs, qualifies leads, prepares transparent outreach, manages conversations and follow-ups, generates proposals, and tracks a verified first paid sale.

## Locked decisions

- Completely separate from AFSANA.
- Initial market: Karachi, Pakistan; first niche: independent restaurants and cafes.
- First offer: Restaurant Digital Starter — responsive site, menu, gallery, location and enquiry route. Scope and price require owner approval.
- Ten role-based agents: ORBIT, SCOUT, LENS, SIGNAL, ECHO, RELAY, CLOSER, PULSE, STUDIO and BEACON.
- One lightweight orchestrator; not ten always-on AI workers.
- Default mode: Assisted; all agents disabled and outbound globally paused.
- Cloudflare Workers + Static Assets, D1, React, TypeScript, Vite and Hono.
- Authentication: Cloudflare Access identity, with D1 membership and application RBAC. Passwords are not stored in this project.
- Cloudflare Zero Trust Free currently supports up to 50 users; verify the current limit before expanding.

## Stack

- Node.js 22.23.0 or later.
- React 19, Vite 8, TypeScript and Hono.
- Cloudflare CLI (cf) and cloudflare.config.ts.
- Dedicated D1 database: autonomous-sales-hq, APAC.

## Local development

    npm install
    npm run dev

## Checks

    npm run typecheck
    npm test
    npm run build

## Deploy

See docs/DEPLOYMENT.md. Protect the Worker with Cloudflare Access before use. Private API routes fail closed when Access identity is missing. Add only approved member emails to the Access policy and manage application roles in the dashboard.

## Safety

- /api/health is the only public API endpoint.
- Private APIs require a validated Cloudflare Access identity and an active D1 membership.
- No passwords, API keys, customer records, private messages or raw lead lists in this public repository.
- Outbound requires channel permission evidence, suppression checks and owner approval.
- AI assistants disclose that they are AI and never impersonate human employees.
- A sale is counted only after accepted scope and independently verified payment.
