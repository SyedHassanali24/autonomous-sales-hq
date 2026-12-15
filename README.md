# Autonomous Sales HQ

**Repository:** autonomous-sales-hq  
**Tagline:** Your AI-powered growth desk.

Autonomous Sales HQ is a free-first, human-supervised sales operations platform for a digital agency. It is designed to discover potential business opportunities from permitted sources, research needs, qualify leads, prepare transparent outreach, manage conversations and follow-ups, generate proposals, and track a verified first paid sale.

> Phase 1 foundation is under active development. Not deployed. No agents are running, no real prospect data is loaded, and outbound messaging is disabled.

## Locked decisions

- Completely separate from AFSANA. Do not modify AFSANA repositories or Cloudflare projects.
- Initial market: Karachi, Pakistan; first niche: independent restaurants and cafes.
- First offer: Restaurant Digital Starter — mobile-first site, digital menu, gallery, location and enquiry link. Owner approval is required for scope and price.
- Ten roles: ORBIT, SCOUT, LENS, SIGNAL, ECHO, RELAY, CLOSER, PULSE, STUDIO and BEACON.
- One lightweight orchestrator; not ten always-on AI workers.
- Default mode: Assisted. All agents disabled and global outbound pause enabled.
- Cloudflare Workers + Static Assets, D1, React, TypeScript, Vite and Hono.
- No R2 dependency, paid lead database, mandatory paid AI API or unsolicited bulk outreach in the MVP.

## Repository structure

- src/client — dashboard and design system.
- src/worker — API foundation.
- src/shared — scoring and outbound permission guard.
- database/migrations — D1 schema and seed data.
- tests — scoring and permission tests.
- docs — roadmap, architecture, visual system, agent runbook, sales playbook and compliance.
- planning — implementation status and release gates.

## Prerequisites

- Node.js 22.23.0 or later from the supported Cloudflare CLI versions.
- npm.
- Cloudflare account for eventual preview and deployment.

## Local development

    npm install
    npm run dev

## Quality checks

    npm run typecheck
    npm test
    npm run build

## Cloudflare

This new project uses cloudflare.config.ts with the Cloudflare Vite plugin and cf CLI. Do not add a legacy Wrangler config. D1 is bound as DB and static assets as ASSETS. Confirm the intended Cloudflare account and environment before provisioning or deploying.

## Security boundaries

- /api/health is the only implemented API endpoint in the foundation.
- Other API routes return 501 until their phase is implemented.
- Authentication and RBAC must exist before private CRM data is served.
- Every outbound action must verify channel-specific permission evidence, suppression lists and owner approval during the MVP.
- Never commit passwords, API keys, customer records, private messages or unredacted logs to this public repository.
- AI assistants must identify themselves transparently and never impersonate a human employee.

The first sale is counted only after customer acceptance and independently verified payment. A lead, sent proposal or verbal promise is not revenue.
