# Autonomous Sales HQ

**Repository name:** `autonomous-sales-hq`  
**Tagline:** Your AI-powered growth desk.

Autonomous Sales HQ is a free-first, human-supervised sales operations platform for a small digital agency. It is designed to discover potential business opportunities from permitted sources, research needs, score and organize leads, prepare transparent outreach, manage replies and follow-ups, generate proposals, and track the first paid sale.

> Phase 1 starter source is being committed. This project is not yet deployed. No agents are running, no real business data is loaded, and outbound messaging is disabled.

## Product decisions locked

- Completely separate from AFSANA; do not modify AFSANA repositories or Cloudflare projects.
- Product name: **Autonomous Sales HQ**; repository: `autonomous-sales-hq`.
- Dark premium midnight-navy, slate, electric-violet and cyan design system.
- Initial market: Karachi, Pakistan; first niche: independent restaurants and cafes.
- Initial offer: Restaurant Digital Starter — mobile-first site, digital menu, gallery, location and WhatsApp enquiry link. Final package and price are owner-approved only.
- Ten roles: ORBIT, SCOUT, LENS, SIGNAL, ECHO, RELAY, CLOSER, PULSE, STUDIO and BEACON.
- One lightweight orchestrator and task engine; do not deploy ten always-on AI workers.
- Default automation mode: Assisted. All agents are initially disabled and outbound activity remains paused.
- Cloudflare Workers + Static Assets, D1, React + TypeScript + Vite.
- No R2, no paid lead database, no paid AI API, and no unsolicited bulk outreach in the MVP.

## Repository contents

- `src/client/` — responsive dark dashboard preview and theme.
- `src/worker/` — API foundation and non-sensitive health endpoint.
- `src/shared/` — deterministic lead scoring and fail-closed outbound permission gate.
- `database/migrations/` — D1 schema and safe paused/draft seed data.
- `tests/` — unit tests for scoring and permission checks.
- `.github/workflows/ci.yml` — typecheck, tests and build pipeline.
- `docs/` — product, technical architecture, design system, sales playbook, compliance and runbooks.
- `planning/` — implementation boundaries, build status and exit criteria.

## Prerequisites

- Node.js 22.18+.
- GitHub repository access.
- Cloudflare account and `cf` CLI authentication for deployment.
- Verified agency identity and customer-contact channels before external communication.

## Local development

```bash
npm install
npm run dev
```

## Quality checks

```bash
npm run typecheck
npm test
npm run build
```

A lockfile should be generated with `npm install` on the first network-enabled build environment, then committed for reproducible CI.

## Cloudflare

The new project uses `cloudflare.config.ts` and the Cloudflare Vite plugin. D1 is declared as a binding named `DB`. Provisioning and applying migrations must happen only after confirming the target Cloudflare account and environment.

## Security boundary

- `/api/health` is the only implemented API endpoint in this foundation.
- Other API paths return `501 PHASE_NOT_IMPLEMENTED`.
- Authentication and RBAC must be completed before business/contact records are served.
- Every external outbound action must require current channel-specific permission evidence, suppression-list checks and owner approval during the MVP.
- Secrets never belong in Git, the frontend bundle or this public repository.
- AI assistants must identify themselves transparently and must not impersonate human employees.

## Important

A public repository means all code and documentation are public. Do not put customer data, API keys, Cloudflare IDs, private customer messages or unredacted logs in it.