## Current SCOUT migration 0011 and integrated Preview release gate — 24 December 2026

This current addendum supersedes earlier release heads, CI numbers and Preview deployment counts below. Older dated material is retained as history only.

- PR #30 is open, Draft and unmerged at current candidate head `9bc8df2c6493d20cf5e1bc73c330ca363f62b097`. CI #1331 is queued on this exact head after the 24 December status-document refresh; no result is claimed yet. Parent CI #1328 passed on `25d309d9`: **80/80 test files and 643/643 tests**, dependency audit 0 vulnerabilities, TypeScript/Worker checks, Cloudflare Worker build and D1 integration tests.
- Latest application-code baseline is `6108d78cc5da42969563c05923650352e46df214`; commits through current PR head after that baseline are release-documentation-only. Current PR #30 candidate is not deployed.
- Native Cloudflare Preview `harbour-table-demo` (Preview ID `c2125407bcb34ffc87372dca4f1154bc`) exists on Worker `autonomous-sales-hq`. Latest deployment is **#7**, ID `9e9ae101-d8e3-4e72-a88d-032299d6291f`, source `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a` / tag `0371d6a`; this is older than the current application-code baseline. Its dedicated D1 is `5498bec6-1d49-4ce7-89c5-f61761670ad2`; `APP_ENV=preview`, Preview Access audience and isolated rate-limit bindings are present.
- Preview D1 ledger is `0001`–`0010` with matching checksums. `proposals.tax_evidence_ref` is `TEXT NOT NULL DEFAULT ''`. `source_registry.adapter_id` / `adapter_enabled`, migration 0011 and the three SCOUT tables are absent. Exact migration 0011 Git blob SHA is `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e`.
- Production D1 ledger remains `0001`–`0009`. Production records: 5 businesses, 5 contacts, zero contact permissions, discoveries, conversations, proposals or deals; five services Draft and one package Draft; agency legal name and website blank; `identity_verified=0`.
- Preview records: zero businesses, contacts, contact permissions, discovery records, deals, proposals and tasks; members has one Owner. Production and Preview each have ten paused/disabled roles, both global pauses true, `automation_mode=assisted`, and zero tasks. Every successful D1 SELECT/PRAGMA in this audit reported `rows_written=0`.
- Preview Access application has one configured Owner-only Allow policy. This is configuration read-back only; actual browser Owner login, non-Owner denial and authenticated API behavior remain untested.
- Migration 0011 runbook is prepared-only and targets Preview D1 only. Controlled order is two source-registry columns → three SCOUT tables → four indexes → read-only verification of 42 columns, six foreign keys, six CHECK constraints and four indexes → insert exact checksum in `schema_migrations`. Do not apply it without separate explicit Owner approval.
- Candidate Preview workflow has four false-by-default attestations: ledger reconciled, migration 0010 verified, migration 0011 applied/verified and Preview deployment approved. It performs read-only preflight and does not apply migration SQL. Select `integration/sales-hq-owner-review-candidate` to use the four-gate workflow; `main` still has the older three-gate workflow.
- The actual Production workflow on `main` was re-read on 24 December: it is manual `workflow_dispatch` only with Owner identity and attestation checks; no push trigger is present. Classic branch protection / required PR checks remain unverified.
- Browser Owner/non-Owner access, CRM end-to-end, desktop/mobile/tablet, keyboard/focus/zoom, screen-reader, network capture and post-QA D1 review remain independent manual QA gates.
- Production Worker latest deployed version remains `b35eb0f9-bf8f-4d49-8292-704e770ee878`, created 18 December 2026. Production migrations and deployment require separate approvals. No merge, migration, deployment, agent activation, live SCOUT query or prospect contact is authorized by this addendum.
- SRB's public register lists Notification 66/2026 dated 23 December 2026, but the accessible notice text was unavailable; do not infer its effect on Rule 42I. Tax classification remains pending adviser review.

All Production and Preview D1 queries in this 24 December refresh were SELECT/PRAGMA-only; each successful result reported zero rows written.

No merge, migration, Preview/Production deployment, agent activation or prospect contact is authorized by this record.

## Current verified status — 21 December 2026

This dated snapshot supersedes earlier status lines in this record where they conflict. Database statements below refer to read-only verification.

- Latest PR #30 application candidate: `da7929455dac42e846cf7569bf5dd26586e83a92`. Exact-head CI [#50748610328](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50748610328) passed **71/71 test files and 492/492 tests**, TypeScript/Worker type-check, Worker build and locked dependency audit with **0 high/critical vulnerabilities**. The newest addition is a concurrent Owner approve-vs-reject regression for ORBIT handoffs; it proves a single terminal decision, exactly matching audit evidence, and a child task only when approval wins. Duplicate proposal and double-approval races are also covered. The candidate includes Owner-only audited suppression management, exact-channel ECHO draft suppression, deterministic PULSE/CLOSER selection and bounded internal role handlers. PR #30 remains open, Draft and unmerged.
- Production-safety PR #33: branch `safety/current-main-production-manual-only-2026-12-19`, exact head `592c228f3e99a1e48b98f190d7d443968d55f481`, open, Draft and unmerged. Exact-head CI [#50731597724](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50731597724) passed **17/17 test files and 70/70 tests**, type-check/build and dependency audit with **0 vulnerabilities**. Neither PR has a submitted review.
- Preview D1 `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`) was last verified read-only with migration ledger 0001–0010 and expected checksums; `proposals.tax_evidence_ref` is `TEXT NOT NULL DEFAULT ''`. Last SQL verification reported **0 rows written**. Production remains outside the approved Preview-only migration 0010 scope.
- Preview safety baseline: all ten seeded roles are disabled, no dry-run roles/tasks/runs exist, and both global agent pause and outbound pause are true.
- The integrated PR #30 Worker has **not** been deployed to Harbour Table Preview. The latest known named Preview remains older demo-only Preview #5, source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`; it is not the integrated candidate.
- `main` is at `9aafbecafe9c7706754119d8029ae7785af1162a`; its Production workflow still has `push: branches: [main]`. GitHub branch metadata reports `protected=false` and required-status-check enforcement `off`; no repository rulesets were returned. The separate classic branch-protection endpoint returned HTTP 403. PR #33's manual-only workflow changes are not active on `main`.
- Manual browser QA remains **NOT RUN**: owner sign-in, non-owner denial, direct-navigation authorization, responsive 360px/390px/tablet/desktop layouts, keyboard/focus, 200% zoom, screen reader, existing-dashboard regression, browser-network capture and post-interaction Preview D1 audit still require evidence.
- No merge, integrated Preview deployment, Production deployment/migration, agent activation or customer contact occurred in this refresh.

**Date:** 16 December 2026  
**Integrated branch:** `integration/sales-hq-owner-review-candidate`  
**Status:** The named Preview deployment #5 remains the older demo-only app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`; it is not the integrated PR #30 candidate. PR #30 is still draft/unmerged at current docs head `150af903ac80b688bb97f4c93465515f211d7a82`. The integrated candidate now has a manual owner-only Preview workflow with ledger/migration/deploy attestations, but no integrated Preview deployment has been run. Preview D1 ledger reconciliation and migration 0010 remain unapproved; browser/manual QA is incomplete.

## Production boundary

The production configuration must not be used as a preview deployment target. The production Worker, D1, scheduled trigger, routes and secrets must remain unchanged.

The isolated Preview deployment evidence in PR #27 records:
- Preview URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev
- Latest unique deployment URL (Preview deployment #5): https://b3bbbdeb-autonomous-sales-hq.eastwala12.workers.dev
- Dedicated synthetic-only Preview D1: `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`)
- Preview-only Access audience and `APP_ENV=preview` metadata.
- Preview workflow run #6 (`49737066217`) completed successfully for app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`; Cloudflare API confirms Preview deployment #5 (`b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297`) is the latest named Preview deployment.

Latest application/test-code head is `32af2899cbcedd6a9c2e4e07417a2fdf42bacc7c` in PR #30. Exact-head CI #479 (`49760354962`) passed: 31 test files / 175 tests, Worker/TypeScript type-check and Cloudflare build. Current docs head `150af903ac80b688bb97f4c93465515f211d7a82` is undergoing exact-head CI #480. The source deployed in Preview #5 is older demo-only code; it is not a Preview of the integrated candidate.

## Independent Cloudflare verification — 16 December 2026

Read-only Cloudflare API checks confirmed:

- Preview `harbour-table-demo` exists with Preview ID `c2125407bcb34ffc87372dca4f1154bc` and the expected stable URL.
- Latest Preview deployment #5 is commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`; deployment environment sets `APP_ENV=preview`, binds `DB` to Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`, and carries Preview audience `3a560b8dba044bb6bb4c697c6ef63c7d1d79df535c48dedce28f86814050407b`.
- Separate Access application `e7224ed0-99dc-4da3-a88d-171a4a8a3a16` targets `preview_worker`; its only Allow policy restricts access to the workspace owner email.
- Preview D1 contains 30 migrated tables. Read-only audit after Preview #5 found zero rows in businesses, contacts, contact_permissions, discovery_records, deals, proposals and tasks; the members table contains one active owner membership for the owner-only Preview workspace. The latest read-only SQL returned `rowsWritten=0`.
- The production Worker continues to show its production D1 binding and 15-minute schedule. Preview deployment metadata independently shows the Preview D1 override; do not confuse the parent Worker's production configuration with the Preview deployment's bindings.

This is configuration-level verification only. A read-only Cloudflare Access policy-test request returned `invalid_user_id`; the policy rule is confirmed, but actual identity allow/deny is untested. The unauthenticated Preview URL could not be opened by the web fetch tool; that is not evidence of Access denial. Browser owner/non-owner sign-in, network inspection and interactive UI/accessibility tests remain unverified.

## Required post-deploy verification

The deployment record is not a substitute for independent verification. Confirm the following against the actual Preview before release:

1. **Worker identity:** confirm the preview destination is isolated from the production Worker.
2. **D1:** confirm only the dedicated Preview D1 is bound and used; no production customer data is copied.
3. **Triggers:** confirm no scheduled trigger exists on Preview.
4. **Access:** confirm a separate Access application/policy protects Preview and only the owner/named QA testers are allowed.
5. **Secrets and integrations:** confirm production messaging, payment, customer-data and agent credentials are not present or active.
6. **Routes/domains:** confirm no production route or custom domain was changed.
7. **Network and data audit:** inspect browser network activity and Preview D1 before/after QA; confirm no unexpected external calls or production writes.
8. **Cleanup:** retain a documented removal plan for Preview Worker, Access app and Preview D1 after QA.

## Manual QA execution record

Only mark a check PASS after testing the actual isolated Preview and recording evidence.

| Check | Expected result | Evidence / status |
|---|---|---|
| Preview Worker destination | Named Harbour Table Preview uses the dedicated preview_worker destination | CONFIG PASS — Access app read-back |
| Preview D1 binding | Named Preview uses only synthetic Preview D1 | CONFIG PASS — deployment #5 binding read-back |
| Preview data baseline | No real business/customer data and no writes during audit | PASS — zero target rows; read-only query reports rowsWritten=0 |
| Preview Cron | No scheduled job runs in Preview | SOURCE CONFIG PASS — `isPreview ? []`; Cloudflare Preview deployment response does not expose a direct per-preview schedule listing |
| Access policy configuration | One Allow policy, owner email only | CONFIG PASS — app/policy read-back |
| Owner sign-in | Owner can authenticate and open Demo Lab | NOT RUN — needs a real owner browser session |
| Non-owner denial | Non-owner is denied by Access and cannot open Demo Lab | NOT RUN — no test identity/session available |
| 360px and 390px mobile | No clipping or horizontal scroll | NOT RUN |
| Tablet and desktop | Layout adapts; dashboard unaffected | NOT RUN |
| Keyboard | All controls reachable; focus visible; filters operable | NOT RUN |
| 200% zoom | Content reflows without loss | NOT RUN |
| Screen reader | Navigation, headings, filter state and notices announced meaningfully | NOT RUN |
| Demo interactions | Filters work; enquiry notice is local only | NOT RUN — browser interaction pending |
| Network inspection | No unexpected external calls, message sends or payment calls | STATIC TEST PASS; live browser network capture NOT RUN |
| Dashboard regression | Existing dashboard, CRM, login and navigation still work | NOT RUN |
| Post-interaction D1 audit | Only synthetic Preview DB touched; no unexpected rows | NOT RUN — no interactive QA has been performed |

## Release decision

Keep PR #27 draft. Do not merge, deploy to production, or announce the demo as customer-ready until:
- isolated Preview boundaries are independently verified;
- the entire manual QA matrix is completed with evidence;
- defects are fixed and CI passes on the final source commit;
- the owner explicitly approves release.

No customer outreach, CRM mutation, production change or production deployment is authorized by this document.


## Latest named Preview #5 verification — 16 December 2026

Cloudflare API readback of the named native Preview confirms:
- Preview ID `c2125407bcb34ffc87372dca4f1154bc`, slug `harbour-table-demo`.
- Latest deployment #5: `b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297`, unique URL `https://b3bbbdeb-autonomous-sales-hq.eastwala12.workers.dev`, source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`.
- Deployment environment: `APP_ENV=preview`; D1 binding is the dedicated synthetic-only Preview DB `5498bec6-1d49-4ce7-89c5-f61761670ad2`; Access audience matches the separate Preview Access app.
- The parent Worker's generic version-preview URL is a distinct endpoint and reports production D1; do not use that URL for Harbour Table QA.
- Preview D1 read-only row counts: businesses, contacts, contact permissions, discovery records, deals, proposals and tasks are zero; members has the single owner membership. Query metadata reports zero rows written.
- Preview #5 source includes the owner-only shared role guard. Later test-only commits add role-access and demo-isolation checks; no application source/config/assets changed after #5.
- Integrated PR #30 exact-head CI #405 (`49745109821`) passed: 24 test files / 116 tests, Worker/TypeScript type-check and Cloudflare build. No integrated Preview deployment has yet been run.

This still does not verify actual browser sign-in, non-owner denial, viewport behavior, keyboard/screen-reader behavior or browser network activity. Keep those manual rows NOT RUN until evidence exists.


## Current verified integrated candidate — 17 December 2026

PR #30 remains open, draft and unmerged on `integration/sales-hq-owner-review-candidate`.
Current head: `1b76d9c231039e68ada83cac810338766ecf986e`.
Exact-head CI run [#50004839225](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50004839225) completed successfully.

### Preview D1 — independently verified

- Target: `autonomous-sales-hq-preview`, UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`.
- Migration ledger contains all 10 rows, 0001–0010, with verified Git blob checksums.
- `proposals.tax_evidence_ref` exists as `TEXT NOT NULL DEFAULT ''`.
- Migration 0010 checksum is `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`.
- No Production D1 write or migration was performed.

### Current Cloudflare Preview — not yet integrated

The latest named Preview deployment is still Preview #5, source commit
`44565cac56fd22c2099d9d579de54b7ee0fc1977`, not the current PR #30 head.
Its stable URL remains
`https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`.

Cloudflare API read-back confirms Preview #5 uses:
- `APP_ENV=preview`;
- dedicated Preview D1 UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`;
- the dedicated Preview Access audience;
- `/api/*` Worker-first asset routing.

The separate Access application is configured for the `preview_worker` destination with one Allow policy limited to the workspace owner identity. This confirms configuration, not an interactive owner login or non-owner denial. Browser QA remains NOT RUN. The Preview health URL could not be reached from this execution environment; no runtime health result is claimed.

The parent Worker script still has its Production D1 binding and 15-minute schedule. Those are Production script settings and must not be confused with Preview #5's Preview D1 binding. The integrated Preview source configuration sets `triggers: isPreview ? []`; the deployment verification workflow now checks this source invariant before deploying.

### Deployment workflow correction and current blocker

The owner-gated workflow is present on the PR #30 feature branch but absent from `main`. GitHub therefore cannot dispatch it from the default branch yet. No deployment has been run.

The workflow now requires:
1. A release reference and exact `source_commit`.
2. The three explicit attestations: Preview ledger reconciled, migration 0010 applied, and Preview deployment approved.
3. Dispatch by the owner account from `main`.
4. A live PR #30 API check confirming the supplied source SHA is still the open PR head.
5. Checkout and build of that exact PR commit (not `main`).
6. Post-deploy Cloudflare API checks for commit SHA, Preview D1, `APP_ENV`, Access audience, deployment URL and the exact Preview bindings.
7. A safe GET probe of `/health`; an Access challenge is reported separately and still requires owner-authenticated browser verification.

This workflow performs no D1 migrations and runs only `cf previews deploy`. It contains no Production deploy command.

A separate owner-controlled change must make this workflow available on `main`. PR #30 must remain unmerged. No Production deployment, Production database mutation, agent activation, scheduled Preview job, or customer contact is authorized or performed.

### Remaining QA after deployment

- Verify the exact deployed source SHA and Preview D1/API bindings.
- Complete owner sign-in and non-owner denial tests.
- Verify desktop, tablet and mobile layouts.
- Complete keyboard, 200% zoom and screen-reader checks.
- Inspect browser network activity and verify there are no unexpected external calls or writes.
- Re-audit Preview D1 after interactive tests; keep all test data synthetic.


## Refreshed integrated-release status — 17 December 2026

This status supersedes earlier dated candidate-head, migration-pending and health-route statements in this document. Historical Preview #5 records remain useful only for identifying that older deployment.

### Current source and CI

- PR #30: open, Draft and unmerged.
- Integration branch: `integration/sales-hq-owner-review-candidate`.
- Verified source head before this documentation refresh: `be701d619b6c47440b44678091e305f5dfbb7ae6`.
- Exact-head CI run `50008067526` passed before this documentation-only refresh. The final updated branch requires a new exact-head CI result.

### Preview D1 state

- Database: `autonomous-sales-hq-preview`, UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`.
- Ledger migrations `0001`–`0010` are reconciled and verified.
- `proposals.tax_evidence_ref` is present as `TEXT NOT NULL DEFAULT ''`.
- Migration 0010 Git blob checksum: `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`.
- Do not repeat any ledger or schema writes. Production D1 remains untouched.

### Integrated Preview workflow and blocker

- The owner-gated workflow is present on the PR #30 branch but absent from `main`; it cannot yet be dispatched from the default branch.
- It requires dispatch on `main` by `SyedHassanali24`, the exact current open PR #30 head, and the three Preview attestations.
- It runs validation/build, uses only `cf previews deploy`, verifies Preview identity/bindings and checks `GET /health`. It performs no D1 migrations. An Access challenge is recorded separately and does not replace authenticated owner verification.
- No integrated Preview deployment has been run. Preview #5 remains on older source `44565cac56fd22c2099d9d579de54b7ee0fc1977`.

### Main-branch safety blocker

A 17 December 2026 snapshot recorded no repository rulesets and described `main` as unprotected; that wording overstated what the rulesets check established. The current 21 December read-only check again returned an empty rulesets list, while the classic branch-protection endpoint returned HTTP 403 and could not be inspected. Therefore classic branch protection and required checks are **unverified**. The current Production workflow still contains `push: branches: [main]` and runs `npx cf deploy --prebuilt`; the hardened manual-only workflow remains on PR #33, not `main`. A merge can therefore trigger Production deployment. Do not merge PR #30 or any helper PR until the Production workflow is made manual-only and the owner confirms branch protections directly.

### Remaining release checks

Owner sign-in, non-owner denial, mobile/tablet/desktop, keyboard, 200% zoom, screen-reader, browser network inspection, post-interaction Preview D1 audit and dashboard regression remain NOT RUN. No Production deployment, agent activation, outbound messaging or customer contact has occurred.
