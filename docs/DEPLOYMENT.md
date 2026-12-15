# Cloudflare deployment

## Current resources
- Worker name: `autonomous-sales-hq` (not deployed yet).
- D1 database: `autonomous-sales-hq`.
- D1 UUID is pinned in `cloudflare.config.ts`.
- Database region: APAC.
- All seeded agents are disabled; global outbound pause is enabled.

## One-time GitHub secret

This repository is public. Never commit an API token, place it in source code, or send it in chat.

1. Open Cloudflare Dashboard → My Profile → API Tokens → Create Token.
2. Create a custom token for this project. To create the first Worker, use the Workers product-level `Admin` role at the account scope. Cloudflare requires product-level Admin to create a new Worker; `Editor` is enough only after the Worker exists.
3. Do not grant R2, KV, zone/DNS, billing or unrelated permissions. The D1 database already exists and is bound; deployment does not require separate permission to query D1.
4. Copy the token once.
5. Open GitHub repository → Settings → Secrets and variables → Actions → New repository secret.
6. Name it `CLOUDFLARE_API_TOKEN` and paste the token as the secret value.

Cloudflare account ID is pinned in `cloudflare.config.ts`, so a separate account ID secret is not needed.

## Deploy

1. Open the GitHub Actions tab.
2. Select `Deploy to Cloudflare`.
3. Select `Run workflow` on `main`.
4. The workflow installs dependencies, type-checks, runs tests, builds, performs a deployment dry run, and then deploys.
5. Review the completed run and the Worker URL printed by Cloudflare.

Deployment is manual by design. Pushing to `main` does not automatically publish production.

## Reduce token scope after the first deployment

After the first Worker is created, revoke the broad creation token and replace the GitHub secret with a token scoped to the individual `autonomous-sales-hq` Worker using the Workers `Editor` role. Future deployments then do not need account-wide Worker-creation permission.

## Release gates
- The dashboard foundation may deploy, but it is not yet a usable CRM product.
- Authentication and RBAC must be completed before private lead/contact data is stored or exposed.
- `/api/health` is implemented; other API routes intentionally return `501`.
- No discovery, outreach, email, WhatsApp, follow-up or sales agents are activated by deployment.
- Do not enable outbound communication until channel integrations, permission evidence, suppression checks, owner approval and end-to-end tests exist.