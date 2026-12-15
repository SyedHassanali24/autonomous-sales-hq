# Harbour Table — Cloudflare Worker Previews architecture correction

**Date:** 15 December 2026  
**Branch:** `feat/harbour-table-demo`  
**Status:** Documentation correction only. No Cloudflare resource created, no config changed, no deployment run.

## Correction to the earlier isolated-preview proposal

Cloudflare now supports branch-scoped Worker Previews under the same Worker identity. A separate Worker is not inherently required. Each Preview has its own code, URL, variables/secrets, bindings configuration and observability. Preview URLs are public by default unless protected with Cloudflare Access.

The safe path for this repository is to evaluate native Worker Previews using the existing `cf` configuration system, not to copy Wrangler commands or add a Wrangler config. Cloudflare's current docs show `isPreview` in `cloudflare.config.ts` for selecting Preview-specific resources.

Official references:
- https://developers.cloudflare.com/workers/previews/
- https://developers.cloudflare.com/workers/previews/configuration/
- https://developers.cloudflare.com/workers/previews/resources/

## Mandatory isolation checks for this repository

The current `cloudflare.config.ts` declares the production D1 database ID directly. A Preview that uses the same D1 database ID shares the same rows and schema. Therefore, do not create a Preview until the configuration explicitly selects a dedicated synthetic-only D1 database for Preview.

Before any preview deployment:

1. Confirm the installed `cf` CLI supports the current Worker Preview flow and the `isPreview` config callback. Do not install Wrangler or add Wrangler config to this project.
2. Create a separate D1 database for preview using the approved Cloudflare account, only after checking name/ID collision and confirming the intended free-tier/resource impact.
3. Update `cloudflare.config.ts` through its `defineConfig(({ isPreview }) => ...)` callback so `DB` selects the dedicated Preview database when `isPreview` is true and the existing production database only for production.
4. Ensure Preview configuration contains no production secrets, live messaging/payment integrations, customer data, production service bindings, production routes, or scheduled triggers. Cloudflare documents that routes and Cron Triggers target production rather than Preview; nevertheless inspect the generated/deployed Preview configuration and ensure no production-side invocation is enabled.
5. Configure a Preview-specific `APP_ENV=preview` and fail-closed behavior for any outbound integrations.
6. Protect Preview URLs with Cloudflare Access before sharing them. They are public by default.
7. Apply only synthetic schema/data to the Preview D1. Never copy production customer records.
8. Deploy a Preview only using the documented `cf` Preview command after verifying the installed CLI documentation/help and generated configuration. Do not invoke the repository's production deploy workflow.
9. Verify Preview URL, D1 binding ID, secrets, routes, triggers, Access policy, network requests and D1 writes.
10. Complete the manual QA matrix in `HARBOUR_TABLE_DEMO_QA_RECORD.md`. Delete the Preview and its synthetic D1 only after preserving the QA record.

## Important distinction

A Worker Preview is isolated only to the extent that its bindings and integrations are configured safely. A Preview bound to the production D1 ID still shares production data. A Preview service binding may call a deployed Worker, and some integrations/workflows are not automatically preview-isolated. Treat every binding as a separate review item.

## Current gate

- Automated CI: PASS on latest feature-branch commit before this document.
- Native Preview config: NOT IMPLEMENTED.
- Preview D1: NOT CREATED.
- Access protection: NOT CONFIGURED for a new Preview.
- Preview deployment: NOT RUN.
- Browser/manual QA: NOT RUN.
- Production deployment: NOT authorized or performed.

Keep PR #27 draft. Do not merge or deploy to production. This correction supersedes the earlier suggestion that a separate Worker is the only safe preview architecture; the required invariant is separate Preview resources and verified configuration, not a particular Worker naming scheme.
