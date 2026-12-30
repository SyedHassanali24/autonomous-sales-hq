# Isolated preview provisioning runbook
> **Current status — read-only re-verified 30 December 2026:** PR #30 is **Ready for Review, open, unmerged and mergeable**; latest PR head is linked from PR #30; current runtime-code candidate is `a98d842cd8268781b0c4c66eb9d1c95c44a95f6b`. Runtime-code CI [#1509](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/52719708172) passed: **82/82 test files, 701/701 tests**, 0 dependency vulnerabilities, Worker type generation/type-check and build passed. Branch-level CI must pass on the latest documentation/QA head before release. The code candidate includes the fail-closed proposal tax-treatment wording fix and regression tests. The current candidate has **not** been deployed to Preview. Native Preview `harbour-table-demo` remains deployment #11 (ID `f6f11c8b-7032-4a02-9b07-043a665a5b29`), source `aa5721d64a281b3ac19bd461c5965cad12c80c8d`; stable URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev. Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2` has migrations 0001–0011, including exact migration 0011 checksum `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e`; all three SCOUT tables and required schema are present. Latest read-only Preview runtime check: both global pause flags true, all 10 agents paused/disabled, zero queued/running tasks, zero automated sources and zero rows in all three SCOUT tables; query returned `rows_written=0`. Production Worker remains on version 31; Production D1 remains at migration 0009, and Production migrations 0010/0011 are absent. Latest Production safety query confirms both global pauses true, all agents paused, no active tasks or automation-enabled sources, and `rows_written=0`. The candidate Preview workflow is manual and owner-gated: select branch `integration/sales-hq-owner-review-candidate`, not `main`; provide the exact current PR head, migration-ledger reconciliation attestation, migration 0010 attestation, migration 0011 attestation and separate `preview_deploy_approved=true`. The workflow only verifies schema and safety read-only; it never applies migrations. Independent human review, main branch protection and authenticated browser QA remain outstanding. No Preview/Production deployment, merge, migration, Access write, agent activation or customer outreach was performed by this status audit.



> **Latest branch-head update — 30 December 2026:** candidate PR #30 head is `6775f862b9aafb0f325c95439ee72870cea6cb9f`. Exact-head CI [#1513](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/52739004977) passed **82/82 test files, 701/701 tests**, with 0 dependency vulnerabilities; Worker type generation/type-check and build passed. The latest commit is documentation/research-only; the runtime-code candidate remains `a98d842cd8268781b0c4c66eb9d1c95c44a95f6b`. The Cafe Mubarak Foodpanda namesake page for Gulshan-e-Iqbal must not be attributed to the Garden Road, Saddar business. PR #30 has 0 submitted independent reviews and 0 requested reviewers. Production's `main` deployment workflow has been directly verified as manual-only (`workflow_dispatch`, no push trigger); classic branch protection remains unverified.

> Older dated snapshots below are historical context and are superseded by the 30 December 2026 status above. They do not authorize resource changes; any future database or deployment action requires a fresh read-only preflight and its own separate explicit Owner approval.

Historical preparation status (15 December 2026; superseded by the current status above): preparation only. This document does not create or change Cloudflare resources.

## Safety boundary

The existing `autonomous-sales-hq` Worker, its owner-only Access application and its D1 database are production resources. Never point a preview hostname at the production Worker or bind preview code to the production D1 database.

No preview resources should be created until the owner explicitly approves the resource creation step. Keep production unchanged, keep all agents disabled, and keep global outbound paused throughout preview work.

## Verified starting point (2026-12-15)

- Production Worker: `autonomous-sales-hq`.
- Production D1: `autonomous-sales-hq`, UUID `dfbfb388-1e4a-454c-975f-9d66e3dc8428`.
- A production Access application named `Autonomous Sales HQ — Owner Only` protects the existing Worker.
- No separate preview D1 database was found in the account inventory.
- No separate preview Access application was found.
- The existing Worker does not have a Cloudflare Workers Builds configuration, preview branches or preview build triggers.
- The current preview implementation work is in GitHub PR #22. Its CI build is not proof of a deployed preview.

## Required isolated resources

Only after owner approval, create:

1. A separately named Worker, for example `autonomous-sales-hq-preview`, with a distinct `workers.dev` hostname.
2. A new D1 database, for example `autonomous-sales-hq-preview`. Record its database UUID and region; do not reuse the production UUID.
3. A separate Cloudflare Access self-hosted application targeting only the preview Worker hostname.
4. An owner-only Allow policy for the preview Access application. Do not use Everyone or a broad email-domain rule.
5. Preview Worker bindings:
   - `DB` → preview D1 database only.
   - `ACCESS_ISSUER` → preview Access team's issuer URL.
   - `ACCESS_AUDIENCE` → preview Access application's audience tag.
   - Static assets → the preview build's own assets.
6. A separate deployment credential or least-privilege token if the chosen release workflow requires one. Never place credentials in source control or chat.

Do not copy production users, sessions, contacts, prospects, messages, proposals, deals, secrets or other customer data into preview. Use synthetic test records only.

## Provisioning and verification order

> **Historical provisioning checklist.** Steps 1–6 describe resource creation and are retained for audit; the resources already exist. Earlier versions of steps 7–9 are superseded by the 30 December 2026 status above. Preview D1 now contains migrations 0001–0011 with exact checksums. Do not replay ledger reconciliation or migrations 0010/0011.

1. Confirm the owner approved creation of the preview Worker, D1 database and Access application.
2. Create the preview D1 database and record its UUID.
3. Create the preview Worker with a distinct name and hostname.
4. Create the preview Access application and owner-only policy for that exact hostname.
5. Set the preview-only issuer and audience bindings from the preview Access application. Do not modify production bindings.
6. Bind the preview Worker to the preview D1 database and its own static assets.
7. **Already completed — do not repeat:** the Preview migration ledger contains migrations 0001–0010, and all ten stored checksums match their current migration-file Git blob SHAs. No ledger reconciliation is authorized or needed now.
8. **Already completed — do not repeat:** migration 0010 added `proposals.tax_evidence_ref TEXT NOT NULL DEFAULT ''` and its exact ledger checksum. Never replay its ALTER statement.
9. **Already completed — do not repeat:** Preview-only migration 0011 was applied separately and its exact checksum plus SCOUT schema were verified read-only. Preview D1 now has migrations 0001–0011. Production migrations 0010 and 0011 remain unapplied. Any future Preview code deployment still requires the candidate-branch workflow's four attestations and a separate Preview deployment approval. In GitHub Actions select branch integration/sales-hq-owner-review-candidate, not main (which has the older workflow version).
10. Verify the preview URL redirects unauthenticated users to Access and allows only the approved owner identity.
11. Verify preview JWTs are accepted by preview and rejected by production; production JWTs are rejected by preview.
12. Verify the preview Worker is bound to the preview D1 UUID and that no production database binding is present.
13. Verify demo routes and smoke tests. Confirm no CRM mutations, no real outbound integrations, no scheduled agent activity and no public exposure.
14. Record resource IDs, timestamps, test results and rollback steps in the release record.

## Required negative tests

- Unauthenticated preview API request → 401 or Access sign-in challenge.
- Authenticated identity without preview membership → 403.
- Production Access token presented to preview verifier → rejected.
- Preview Access token presented to production verifier → rejected.
- Preview write attempt against a production database → impossible by binding configuration.
- Preview agent/outbound activation → blocked.
- Demo route request must not create CRM leads, conversations, proposals or deals.
- Preview deployment must not change the production Worker version, production Access application or production D1.

## Rollback

If any isolation test fails, stop preview testing and do not loosen Access policies. Disable or delete only the preview resources after recording evidence and confirming no production resource is referenced. Never roll back by changing production Access, production D1 or production Worker bindings.

## Exit criteria

Preview is ready for owner review only when all positive and negative tests pass, the preview resource IDs are recorded, the owner-only policy is confirmed, and the production Worker/version/database are unchanged. Preview readiness does not authorize merging PRs, production deployment, sales outreach, or agent activation.


## Current resource and migration status — 17 December 2026 (supersedes preparation snapshot)

The earlier 15 December section records the pre-provisioning state. The following is the later verified state:

- Dedicated Preview D1 `autonomous-sales-hq-preview` exists: `5498bec6-1d49-4ce7-89c5-f61761670ad2`.
- Separate Harbour Table Preview exists (Preview #5, slug `harbour-table-demo`, Preview ID `c2125407bcb34ffc87372dca4f1154bc`). Its stable URL is `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`.
- Preview #5 is an older demo deployment, source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`; it is not the integrated PR #30 candidate.
- The separate Preview Access application is configured for the Preview destination with an owner-only Allow policy. This is configuration evidence only; real owner sign-in and non-owner denial remain NOT RUN.
- Preview D1 ledger migrations `0001`–`0010` have been reconciled and verified. The `proposals.tax_evidence_ref` column exists as `TEXT NOT NULL DEFAULT ''`; migration 0010 checksum is `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`.
- Production D1 and Production Worker were not modified by the Preview ledger/migration work.

The updated four-attestation PR #30 Preview workflow is on the feature branch; the same workflow path exists on `main` to expose the `workflow_dispatch` button. In Actions, select branch `integration/sales-hq-owner-review-candidate` so the updated candidate version runs. Do not select `main`, whose older three-attestation workflow does not check migration 0011. The workflow requires the exact current PR head and does not apply any D1 migration. Its health probe is `GET /api/health` (the Worker mounts the API beneath `/api`). Do not use the older Preview #12 deployment as evidence that the current integration candidate is deployed.

Manual browser/accessibility/network QA remains outstanding. Preview readiness does not authorize merging PR #30, Production deployment, agents, outbound messaging or customer contact.


## Current Preview release gate — 22 December 2026

The integrated PR #30 candidate now includes migration 0011, `0011_scout_overpass_adapter`, for SCOUT adapter metadata, candidate/run history and daily quota storage. The previously verified Preview database state only covered migrations 0001–0010. The successful Preview deployment #12 used PR source commit `0371d6a0dc8094ec3f6fe4dea95b1557c28e372a`; it does **not** prove migration 0011 or the current branch head is deployed.

- Migration 0011 Git blob SHA at the current candidate: `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e`.
- Prepared runbook: `docs/PREVIEW_MIGRATION_0011_SCOUT_OWNER_APPROVAL_RUNBOOK.md`.
- The Preview workflow now requires a separate `preview_migration_0011_applied=true` Owner attestation and read-only verifies the exact 0011 ledger checksum, both `source_registry` adapter columns, all three SCOUT tables and four SCOUT indexes before deploying.
- The workflow does not execute migrations. The Owner must separately approve and apply Preview-only migration 0011, then verify its exact schema and checksum before the deployment attestation can truthfully be set.
- No Preview D1 mutation, migration 0011 execution, deployment, PR merge, agent activation or customer outreach is authorized or performed by this documentation/code update.

This status supersedes earlier instructions that Preview deployment should be dispatched from `main` or that ledger reconciliation / migration 0010 remain pending. Fresh checks now confirm Preview migrations 0001–0010 and all ten exact checksums. The workflow still requires the first two schema attestations as read-only confirmations; do not repeat those database writes. The remaining schema action is migration 0011, which requires separate explicit Preview-only Owner approval and independent verification. Preview deployment approval remains a separate decision.


## Fresh Preview deployment and schema audit — 23 December 2026

This snapshot supersedes earlier statements that Preview #5 or Preview #12 is the latest Preview deployment.

- **Native Preview resource:** Worker script `autonomous-sales-hq`, Preview name/slug `harbour-table-demo`, ID `c2125407bcb34ffc87372dca4f1154bc`, stable URL `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`. The account has no separate Worker script named `autonomous-sales-hq-preview`; Preview isolation is provided by the native Worker Preview resource, not a second Worker script.
- **Latest deployment:** #7, ID `9e9ae101-d8e3-4e72-a88d-032299d6291f`, unique URL `https://9e9ae101-autonomous-sales-hq.eastwala12.workers.dev`, created 22 December 2026. Cloudflare deployment metadata reports source commit `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a`, tag `0371d6a`, and message `test: fix PULSE review safety regex`. It is older than PR #30's latest application-code baseline `6108d78cc5da42969563c05923650352e46df214`; subsequent release-status commits are documentation-only, and the current integrated candidate has **not** been deployed.
- **Deployment boundary:** `APP_ENV=preview`; `DB` is Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`; `ACCESS_AUDIENCE` is the Preview audience; `EDGE_RATE_LIMITER` namespace `91812001` and `MEMBER_RATE_LIMITER` namespace `91812003`. The source configuration sets `triggers: isPreview ? []`, so no scheduled Cron trigger is attached to a Preview. The Production Worker remains a separate deployment with its Production database and scheduled trigger.
- **Access configuration:** Access app `e7224ed0-99dc-4da3-a88d-171a4a8a3a16`, destination `preview_worker` for the Sales HQ Worker, with exactly one Allow policy restricted to the workspace owner identity. This is a configuration read-back only. Browser Owner sign-in, non-owner denial, session behavior and authenticated API access remain **NOT RUN**.
- **Preview D1 ledger:** migrations `0001`–`0010` are present with their expected checksums. Migration `0011_scout_overpass_adapter` is absent; `source_registry.adapter_id` / `adapter_enabled` and the three SCOUT tables are also absent. `proposals.tax_evidence_ref` is present as `TEXT NOT NULL DEFAULT ''`.
- **Synthetic-data baseline:** row counts are businesses 0, contacts 0, contact permissions 0, discovery records 0, deals 0, proposals 0, tasks 0 and members 1. Every D1 operation in this audit was a read-only SELECT/PRAGMA and reported `rows_written=0`. Production D1 was not modified.
- **Next release gate:** migration 0011 requires a separate explicit Owner approval, then the exact migration file/checksum, full schema, foreign keys, CHECK constraints and indexes must be verified. Only after that may the Owner separately approve the Preview deployment via the four-attestation candidate workflow. The workflow itself performs read-only preflight and deployment; it does not apply migrations. Immediately before the only Preview upload, it re-fetches all paginated PR review submissions and requires the latest independent human APPROVED review to reference the exact current PR head; self-approval, bot approval, stale-head approval, or any unresolved latest CHANGES_REQUESTED review fails closed.
- **No live QA claim:** the Preview endpoint and Access policy have not been exercised with a real browser Owner session and a non-owner test identity. Mobile/tablet/desktop, keyboard, zoom, screen-reader, network activity and post-interaction D1 audits remain outstanding.

No migration, deployment, Access policy change, Worker setting update, production change, agent activation or customer contact was performed by this audit.


## Current Preview deployment and release gate — 30 December 2026

This section supersedes the 17, 22 and 23 December status snapshots above. Those entries remain as historical audit records only.

- **Candidate:** PR #30 is Ready for Review, open and unmerged. The integrated runtime candidate in this snapshot is 4fae41029c206f1ed98d98317a7eb0a8b67c19bb; subsequent documentation-only commits do not change that Worker candidate. Exact-head CI #1490 passed on this SHA: 82/82 test files, 701/701 tests, dependency audit with 0 vulnerabilities, Worker type generation/type-check and build all passed.
- **Live Preview:** harbour-table-demo, Preview ID c2125407bcb34ffc87372dca4f1154bc, stable URL https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev. Latest deployment is #11, ID f6f11c8b-7032-4a02-9b07-043a665a5b29, created 29 December 2026; its source SHA is aa5721d64a281b3ac19bd461c5965cad12c80c8d. PR #30 head 4fae410... is not deployed.
- **Preview isolation:** deployment #11 reads APP_ENV=preview, Preview D1 UUID 5498bec6-1d49-4ce7-89c5-f61761670ad2, the Preview Access audience, and Preview-only rate-limit namespaces 91812001 and 91812003. No scheduled Preview Cron is configured.
- **Preview schema:** migrations 0001–0011 are present. Migration 0011 is 0011_scout_overpass_adapter, checksum aa4a0def8bf5429b94327e02a11f07ac54cb2b7e. The three SCOUT tables, required columns, foreign keys, checks and indexes were confirmed by read-only schema checks.
- **Preview runtime safety:** latest SELECT confirmed agents_globally_paused=true, outbound_globally_paused=true, zero non-paused agents, zero queued/running tasks, zero automated sources and zero rows in scout_adapter_runs, scout_candidates and scout_source_daily_usage. All audit queries reported rows_written=0 and changed_db=false.
- **Manual deployment gate:** the workflow at .github/workflows/preview-harbour-table.yml must be dispatched from the candidate branch integration/sales-hq-owner-review-candidate. It pins deployment to the exact currently open PR #30 head and requires four explicit booleans: preview_ledger_reconciled=true, preview_migration_0010_applied=true, preview_migration_0011_applied=true and preview_deploy_approved=true. It performs zero-write preflight checks and does not execute SQL migrations. No dispatch or deployment was performed during this documentation refresh.
- **Production boundary:** Production D1 still lacks migrations 0010 and 0011. A fresh read-only runtime snapshot confirms both global pause flags true, zero non-paused agents, zero active tasks and zero automated sources; no Production rows were written.
- **Unfinished release work:** independent human review of PR #30, main branch protection and authenticated browser QA (Owner login plus non-owner denial) remain outstanding. Preview readiness does not authorize PR merge, Production migration/deployment, agent activation or customer outreach.
