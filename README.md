# Autonomous Sales HQ

**Repository:** autonomous-sales-hq  
**Tagline:** Your AI-powered growth desk.

A free-first, human-supervised sales operations platform for a digital agency. It discovers business opportunities through permitted sources, researches needs, qualifies leads, prepares transparent outreach, manages conversations and follow-ups, generates proposals, and tracks a verified first paid sale.

> Phase 1 foundation is under development. D1 is provisioned and initialized. The Worker has not yet been deployed. Agents are disabled, packages remain drafts and outbound messaging is paused.

## Locked decisions
- Completely separate from AFSANA; no AFSANA repositories or Cloudflare projects are modified.
- Initial market: Karachi, Pakistan; first niche: independent restaurants and cafes.
- First offer: Restaurant Digital Starter — responsive site, menu, gallery, location and enquiry route. Scope and price require owner approval.
- Ten role-based agents: ORBIT, SCOUT, LENS, SIGNAL, ECHO, RELAY, CLOSER, PULSE, STUDIO and BEACON.
- One lightweight orchestrator; not ten always-on AI workers.
- Default mode: Assisted. All agents disabled and global outbound pause enabled.
- Cloudflare Workers + Static Assets, D1, React, TypeScript, Vite and Hono.
- No R2 dependency, paid lead database, mandatory paid AI API or unsolicited bulk outreach in the MVP.

## Stack and requirements
- Node.js 22.23.0 or later.
- React 19, Vite 8, TypeScript and Hono.
- Cloudflare CLI (`cf`) and `cloudflare.config.ts`.
- Dedicated D1 database: `autonomous-sales-hq`, APAC.
- GitHub Actions CI for typecheck, tests and Cloudflare build.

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
See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Production deployment is manual and requires the `CLOUDFLARE_API_TOKEN` GitHub Actions secret. Never put the token in Git or chat.

## Safety boundaries
- `/api/health` is the only implemented API endpoint in this foundation.
- Other API routes return `501` until their phase is implemented.
- Authentication and RBAC must be completed before private CRM data is served.
- Every outbound action must verify channel-specific permission evidence, suppression lists and owner approval during the MVP.
- Never commit passwords, API keys, customer records, private messages or unredacted logs to this public repository.
- AI assistants must identify themselves transparently and must not impersonate a human employee.

A sale is counted only after customer acceptance and independently verified payment.