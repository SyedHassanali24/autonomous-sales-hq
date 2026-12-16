# Harbour Table — Cloudflare Worker Previews architecture correction

**Date:** 15 December 2026  
**Branch:** `feat/harbour-table-demo`  
**Status:** Documentation correction only. No Cloudflare resource created, no config changed, no deployment run.

## Correction to the earlier isolated-preview proposal

Cloudflare now supports branch-scoped Worker Previews under the same Worker identity. A separate Worker is not inherently required. Each Preview has its own code, URL, variables/secrets, bindings configuration and observability. Preview URLs are public by default unless protected with Cloudflare Access.

The repository already uses `cloudflare.config.ts` and pins `cf` (currently `^1.1.0`) rather than Wrangler. Cloudflare's current `cf` documentation provides `cf previews deploy`, which builds with `isPreview: true`; the `defineConfig` callback receives this flag. Do not add a Wrangler config or switch CLIs for this project. The Cloudflare Workers Previews overview also documents the Wrangler workflow, but the `cf` project command is the matching path here.

Official references:
- https://developers.cloudflare.com/workers/previews/
- https://developers.cloudflare.com/workers/previews/configuration/
- https://developers.cloudflare.com/workers/previews/resources/
- https://developers.cloudflare.com/cf/projects/cloudflare-config/
- https://developers.cloudflare.com/cf/projects/

## Mandatory isolation checks for this repository

The current `cloudflare.config.ts` declares the production D1 database ID directly. A Preview that uses the same D1 database ID shares the same rows and schema. Therefore, do not create a Preview until the configuration explicitly selects a dedicated synthetic-only D1 database for Preview.

Before any preview deployment:

1. Confirm the installed project-local `cf` version and its `cf previews deploy --help` output. The project declares `cf: ^1.1.0`; do not assume the global CLI is the one used by CI. Do not install Wrangler or add Wrangler config.
2. Create a separate D1 database for preview using the approved Cloudflare account, only after checking name/ID collision and confirming the intended free-tier/resource impact.
3. Update `cloudflare.config.ts` through its `defineConfig(({ isPreview }) => ...)` callback so `DB` selects the dedicated Preview database when `isPreview` is true and the existing production database only for production.
4. Ensure Preview configuration contains no production secrets, live messaging/payment integrations, customer data, production service bindings, production routes, or scheduled triggers. Cloudflare documents that routes and Cron Triggers target production rather than Preview; nevertheless inspect the generated/deployed Preview configuration and ensure no production-side invocation is enabled.
5. Configure a Preview-specific `APP_ENV=preview` and fail-closed behavior for any outbound integrations.
6. Protect Preview URLs with Cloudflare Access before sharing them. They are public by default.
7. Apply only synthetic schema/data to the Preview D1. Never copy production customer records.
8. Deploy a Preview only with `cf previews deploy` after verifying the project-local CLI help and generated preview configuration. `cf previews deploy --dry-run` can validate arguments without uploading; use it before a real preview deployment. Do not invoke the repository's production `cf deploy` workflow.
9. Verify Preview URL, D1 binding ID, secrets, routes, triggers, Access policy, network requests and D1 writes.
10. Complete the manual QA matrix in `HARBOUR_TABLE_DEMO_QA_RECORD.md`. Delete the Preview and its synthetic D1 only after preserving the QA record.

## Important distinction

A Worker Preview is isolated only to the extent that its bindings and integrations are configured safely. A Preview bound to the production D1 ID still shares production data. A Preview service binding may call a deployed Worker, and some integrations/workflows are not automatically preview-isolated. Treat every binding as a separate review item.

## Current gate

- Automated CI: PASS on earlier feature-branch commits; this document-only commit still needs its own CI confirmation.
- Native Preview config: NOT IMPLEMENTED; `defineConfig` must become a function receiving `{ isPreview }` and return the complete configuration for each mode.
- Preview D1: NOT CREATED.
- Access protection: NOT CONFIGURED for a new Preview.
- Preview deployment: NOT RUN.
- Browser/manual QA: NOT RUN.
- Production deployment: NOT authorized or performed.

Keep PR #27 draft. Do not merge or deploy to production. This correction supersedes the earlier suggestion that a separate Worker is the only safe preview architecture; the required invariant is separate Preview resources and verified configuration, not a particular Worker naming scheme.


## Live Cloudflare verification — 15 December 2026

A read-only Cloudflare API inspection was completed after the above plan was written. It materially changes the risk assessment:

- The Worker reports Worker Previews as enabled and exposes the Preview URL: `https://6a04114c-autonomous-sales-hq.eastwala12.workers.dev`.
- The active deployment is `7ff15657-eff5-48d7-b4ff-8145972cc914`, created 2026-12-15T12:34:29Z, serving version `6a04114c-8a66-40ad-859e-9183004ff323` at 100%.
- The deployed version metadata explicitly reports `has_preview: true`.
- Most importantly, the deployed version's `DB` D1 binding is `dfbfb388-1e4a-454c-975f-9d66e3dc8428`, the same production D1 ID hardcoded in `cloudflare.config.ts`. This is confirmed, not merely a theoretical risk.
- The Worker settings also report a `*/15 * * * *` scheduled trigger. Preview-specific schedule isolation has not been independently confirmed.
- Cloudflare's Worker diagram does not show an Access policy protecting the Preview URL; Access protection is therefore unverified and the URL must be treated as public.

### Immediate safety gate

Do not open the Preview for demo use, submit forms, create test users, or run any write-capable QA. Do not use it with synthetic data while it is attached to production D1. No production database query or write was made during this inspection.

Before further Preview use, first make Preview configuration select a separately created synthetic D1, explicitly disable scheduled triggers and external integrations in Preview, verify Access protection, and inspect the newly deployed version's actual bindings through the Cloudflare API. The existing live Preview must not be assumed safe merely because it has a preview hostname.

**No Cloudflare configuration, deployment, database, Access policy, or production resource was changed during this inspection.**


## Additional read-only checks — 15 December 2026

- The account's D1 database list returned only one database, `autonomous-sales-hq`; no separate Preview D1 currently exists.
- A read-only query of `sqlite_master` confirms the bound database is populated with the Sales HQ application schema (including leads, contacts, deals, discovery records, permissions, and related operational tables). The earlier D1 list's `num_tables: 0` metadata was inconsistent with the direct SQL result; the direct SQL result is authoritative for this check.
- An account-level Access application named `Autonomous Sales HQ — Owner Only` exists with an allow policy for the owner email. However, the API response identifies its destination as a Worker and does not establish that the specific Preview hostname is protected. Do not treat this as proof of Preview protection.

This strengthens the no-use gate: the Preview is currently bound to the only D1 database listed in the account, and that database contains the live Sales HQ schema. No rows were inserted, updated, or deleted; the schema query reported zero writes.


## Isolated Preview foundation implemented — 15 December 2026

The following foundation work is now complete on `feat/harbour-table-demo`:

1. Created a dedicated Cloudflare D1 database `autonomous-sales-hq-preview` with ID `5498bec6-1d49-4ce7-89c5-f61761670ad2`. It is separate from production D1 `dfbfb388-1e4a-454c-975f-9d66e3dc8428`.
2. Applied the repository's nine migration files in order (0001 through 0009). A read-only verification confirms all expected schema tables exist. The migration-tracking table records 0001 and 0003–0009; 0002 creates the tracking table and records 0001, so it is not itself a tracking row.
3. Read-only counts confirm Preview has zero businesses, contacts, permissions, discovery records, deals, proposals, members, and tasks. No production records were copied.
4. Created Cloudflare Access application `Autonomous Sales HQ Previews — Owner Only`, ID `e7224ed0-99dc-4da3-a88d-171a4a8a3a16`, with a `preview_worker` destination for this Worker and an Allow policy restricted to the existing owner identity-provider email. This protects Preview deployments only; production traffic is not changed by this application.
5. Updated `cloudflare.config.ts` to use the Preview D1 ID and Preview Access audience when `isPreview` is true, keep the existing production D1 and production Access audience otherwise, and omit Cron Triggers from Preview. The production schedule remains unchanged.
6. Updated the Worker to read the Access audience from its environment binding and report the selected environment in `/api/health`. Production retains the existing audience value.

### Still gated

- Latest commit CI must pass.
- A Preview build/deploy must be performed using the repository-local `cf` CLI and the documented `cf previews deploy` flow.
- After deployment, inspect the exact Preview version metadata and confirm its D1 binding equals `5498bec6-1d49-4ce7-89c5-f61761670ad2`, its Access audience equals the Preview Access application audience, and it has no scheduled trigger.
- Verify unauthenticated Preview requests are denied and owner-authenticated requests succeed.
- Only then run the manual UI/network QA checklist. Do not merge or deploy production as part of this Preview task.

No production database, production Access policy, production Worker route, or production deployment was changed by this Preview setup.


## Preview deployment completed — 15 December 2026

The branch-only GitHub Actions workflow completed successfully for commit `982a5fa65363931ab9037be538685e421ec353c1`.

- Preview name/slug: `harbour-table-demo`
- Preview ID: `c2125407bcb34ffc87372dca4f1154bc`
- Stable Preview URL: `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`
- Unique deployment ID: `43a52a45-1ef6-4568-80f9-bb7bd7b907b9`
- Unique deployment URL: `https://43a52a45-autonomous-sales-hq.eastwala12.workers.dev`
- Preview deployment annotations identify the exact Git commit above.
- Deployed Preview environment reports `APP_ENV=preview`.
- Deployed Preview D1 binding reports `5498bec6-1d49-4ce7-89c5-f61761670ad2`.
- Deployed Preview Access audience reports `3a560b8dba044bb6bb4c697c6ef63c7d1d79df535c48dedce28f86814050407b`, matching the Preview-only Access application.
- The Preview deployment response contains only the configured D1 and static asset bindings; the source config sets `triggers: []` when `isPreview` is true. Cloudflare documents that Cron Triggers target production and do not invoke Preview scheduled handlers.
- GitHub CI passed on the deployment commit for both push and pull_request events: dependency install, type generation/typecheck, unit tests, and Cloudflare production build. The separate Preview workflow also passed.

### Remaining manual verification

- The Access application is configured with a `preview_worker` destination and owner-only Allow policy. Interactive browser login/denial testing has not yet been performed in this environment.
- Open the stable Preview URL while signed in through the configured owner identity.
- Complete the responsive, keyboard, 200% zoom, screen-reader, owner/non-owner, dashboard regression, and network QA checklist.
- Re-check D1 counts after manual QA; do not enter real customer or prospect data.
- Keep PR #27 draft; no production merge or deploy.


## Latest Preview deployment and workflow optimization — 15 December 2026

After the initial successful deployment, the Preview workflow was restricted to app/source/config/dependency changes so planning-only documentation edits do not cause unnecessary Preview redeploys.

The workflow-filter commit `eecb5c987958ec0acd1069ace8bf7305abe277e6` was deployed successfully as Preview deployment #3:
- Preview ID: `c2125407bcb34ffc87372dca4f1154bc`
- Stable Preview URL: `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`
- Latest unique deployment URL: `https://85864051-autonomous-sales-hq.eastwala12.workers.dev`
- Deployment ID: `85864051-4a26-4818-b5cb-96ba50efba59`
- Commit annotation: `eecb5c987958ec0acd1069ace8bf7305abe277e6`
- Latest deployed environment again reports `APP_ENV=preview`, the dedicated Preview D1 ID and the Preview-only Access audience.

The latest Preview deployment workflow succeeded, and CI passed on the same commit for push and pull_request events. The Preview workflow now skips planning-only edits; CI still runs on documentation changes.


## Latest native Preview #5 and access reconciliation — 16 December 2026

A further source/Cloudflare reconciliation was completed after role-guard changes:

- The app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977` deployed as named Harbour Table Preview #5 (Preview workflow run #6, GitHub Actions run `49737066217`; deployment ID `b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297`).
- Stable URL remains `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`; unique deployment URL is `https://b3bbbdeb-autonomous-sales-hq.eastwala12.workers.dev`.
- Cloudflare's native Preview API confirms `APP_ENV=preview`, D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`, and Preview Access audience `3a560b8dba044bb6bb4c697c6ef63c7d1d79df535c48dedce28f86814050407b`.
- Preview Access app `e7224ed0-99dc-4da3-a88d-171a4a8a3a16` has one `preview_worker` destination and one Allow policy for the owner identity email. A Cloudflare policy-test endpoint call could not be completed because the API returned `invalid_user_id`; policy configuration is confirmed, but actual identity allow/deny is NOT tested.
- The parent Worker's generic version-preview URL (observed from Worker architecture) is not the named Harbour Table native Preview. It shows production D1 binding and must not be used for Harbour Table QA. Use only the named Preview hostname after owner login.
- Read-only Preview D1 audit after deployment #5 found no business/contact/permission/discovery/deal/proposal/task records; one owner membership remains. Query metadata reports `rowsWritten=0`.
- The Preview source has no scheduled trigger in `cloudflare.config.ts` when `isPreview` is true. Preview deployment metadata returned bindings/env/assets but not an independent schedule field; record this as source-config assurance, not a direct per-Preview trigger API test.
- Latest branch head `18b6bc6854211dc870e15d438e333025fdcb1e95` passed CI push run #357 (`49737194655`) and pull_request run #358 (`49737204198`). These two test-only commits follow deployed Preview #5; app source/config/assets are unchanged after deployment #5.
- The unauthenticated Preview URL could not be opened by the external web fetch tool. This is not evidence of an Access denial. Manual owner login and a non-owner denial test are still required.

### Current decision

Keep PR #27 draft. No owner/non-owner login, browser responsive/accessibility, browser network inspection, or dashboard regression check is marked PASS. No production Worker, production D1, production Access policy, route, schedule, customer data, or AFSANA resource was changed in this work.


## Integrated release candidate status — 16 December 2026

- The selected integrated candidate is PR #30, branch `integration/sales-hq-owner-review-candidate`, head `878bf5bdaee55454e4289102d0e54cb09d719c16`.
- It combines the Harbour Table Demo Lab with configurable/hardened Access JWT validation, owner-attested contact permissions, tax-evidence proposal approval, owner-attested sale verification, and the manual production deployment guard.
- Exact-head CI run #398 (`49742911343`) passed: 23 test files / 109 tests, Worker/TypeScript type-check and Cloudflare build.
- Named Preview deployment #5 remains app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`. It predates the integrated App.tsx/Worker and is **not** evidence of the integrated candidate's browser behavior.
- No integrated Preview deployment, interactive owner/non-owner login, responsive/accessibility browser QA or post-interaction D1 audit has been performed. Keep PR #30 draft until an isolated Preview of this exact integration head is built and the manual matrix is completed.
- Production Worker, production D1, routes and schedules remain unchanged; migration 0010 is present in source only and has not been applied.
