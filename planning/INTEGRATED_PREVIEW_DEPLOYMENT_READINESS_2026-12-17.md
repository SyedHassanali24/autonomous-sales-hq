# Integrated Preview deployment readiness audit — 17 December 2026

## Executive status

The integrated Sales HQ candidate is code- and schema-ready for the isolated Preview path, but it is **not deployed**. The remaining release blocker is GitHub workflow availability and the unsafe current `main` deployment trigger, not the Preview D1 schema.

This is a read-only verification record except for this documentation update on the existing integration branch. No Preview or Production database writes, deployments, agent activation, task enqueue, customer contact, PR merge, or `main` branch changes were performed.

## Exact code candidate — refreshed verification

- Repository: SyedHassanali24/autonomous-sales-hq
- PR: https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30
- Branch: `integration/sales-hq-owner-review-candidate`
- Latest code/test commit validated by CI #709: `5579b48405df404c586b72f9bf82f0f66a028bc5`.
- PR #30 remains Draft, open and unmerged; 107 changed files.
- Latest code/test CI: [run #709](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50031064483) passed on that code candidate: checkout, Node setup, dependency installation, Worker type-check/binding generation, **57 test files / 344 tests**, and Cloudflare production build.
- GitHub commit comparison confirms that all commits after the CI-validated code/test candidate modify only this deployment-readiness Markdown file (33 additions / 7 deletions in the cumulative comparison). No application source, tests, or workflow files changed after CI #709. The application code is therefore still the CI-validated code; the latest audit-only text itself was not re-run.
- The tested code head includes `tests/manualRunPauseRace.test.ts`. Its three source-level regression assertions cover the conditional manual task insert, the post-insert scheduler/agent pause recheck, and the HTTP 409 conflict response rather than a misleading 500. These are code-shape assertions, not a live D1 concurrency test or scheduler run.
- The synthetic ten-agent walkthrough also passed in CI #709. No real customer data was read by that fixture, and no task was enqueued.
- PR review-thread and review-submission queries returned no entries. This is not a substitute for a full code review.

## Preview D1 — read-only confirmation

Target: `autonomous-sales-hq-preview`
UUID: `5498bec6-1d49-4ce7-89c5-f61761670ad2`

Cloudflare D1 Studio read-only checks confirmed:

- Migration ledger contains exactly the expected migrations 0001 through 0010; the 0010 checksum is `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`.
- `proposals.tax_evidence_ref` exists as `TEXT NOT NULL DEFAULT ''`.
- All ten agent role records have `enabled=0` and `status='paused'`.
- The `tasks` table has no persisted task rows.
- The active/enabled agent count is zero.
- D1 reported `rowsWritten=0` for the queries.

No migration or data update was run during this audit. Do not repeat the already-completed Preview migration or ledger reconciliation.

## Cloudflare Preview resource and Access policy — read-only confirmation

- Preview slug/name: `harbour-table-demo`
- Preview ID: `c2125407bcb34ffc87372dca4f1154bc`
- Stable URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev
- Latest existing deployment: Preview #5, deployment `b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297`, created/deployed `2026-12-16T06:42:22.618482Z`.
- Its source commit is `44565cac56fd22c2099d9d579de54b7ee0fc1977`; this is an older demo and **not** the integrated PR #30 candidate.
- Its deployment metadata shows `APP_ENV=preview`, D1 UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`, and the dedicated Preview Access audience.
- The Access application matched that audience and targets the Preview Worker. It has one Allow policy named `Allow only workspace owner`, with one explicit owner identity include and no exclude/require entries. This verifies policy configuration, not actual interactive sign-in or non-owner denial.

All Cloudflare checks in this section used GET/read-only operations.

## Integrated deployment workflows — exact current comparison

### Current default branch (`main`)

Read directly from GitHub:

- `.github/workflows/deploy.yml`, blob `aa8582bf6480fdb1a7382fbdc9e52482e69c512b`.
- The workflow has both `push: branches: [main]` and `workflow_dispatch`.
- Its deploy job has no owner-actor condition and no explicit owner/schema attestations. A push to `main` invokes dependency install, type-check, tests, build, a dry-run deploy, then `npx cf deploy --prebuilt` to Production.
- This is an active release risk: an ordinary merge/push to `main` can trigger Production deployment.

### Candidate branch

- `.github/workflows/deploy.yml`, blob `cc8ba7666bf00f5c532b5023638daadf1988620e`, is manual-only. Its job runs only on `main`, when both actor and triggering actor are `SyedHassanali24`, and both explicit owner and Production-schema attestations are true.
- `.github/workflows/preview-harbour-table.yml`, blob `8a9a7d6ed7fc9a499d606cf13f4654add8613dc0`, is manual-only and owner-gated. It requires the exact current PR #30 head SHA plus three distinct Preview attestations: ledger reconciled, migration 0010 applied, and Preview deployment approved.
- The Preview workflow validates that PR #30 is open, unmerged, based on `main`, and points at the exact supplied SHA before checkout. It verifies the deployed source SHA, Preview D1 UUID, Preview Access audience, `APP_ENV=preview`, and exact binding allowlist.
- It deploys only the isolated Preview, applies no D1 migrations, and probes `/health` for the expected paused/disabled Preview response or a recognized Access challenge.

### Why Preview cannot be dispatched yet

GitHub's `main` workflow directory currently contains only `ci.yml` and `deploy.yml`. The owner-gated `preview-harbour-table.yml` is present only on the candidate branch, not on the default branch required by its own job guard. The candidate's safer `deploy.yml` is also not on `main`.

Therefore the integrated Preview workflow is not currently available for an owner-gated dispatch on `main`. A routine merge/push before resolving the existing Production push trigger could cause an unintended Production deployment. No direct Cloudflare API deployment or workflow bypass is appropriate.

GitHub's repository rulesets endpoint returned an empty list. A fresh branch-object GET reports `protected=false` and `protection.enabled=false` for both `main` and the integration candidate; `main` is still at `fa2facfa111e328976203c6d24caa770e34fff24`. The separate branch-protection subresource returns HTTP 403 to this integration, but the branch-object response is sufficient to confirm no branch protection is currently enabled on either branch.

## Runtime health and browser QA

An unauthenticated GET `/health` was attempted for the existing Preview URL using the available web and container network paths. Both tools failed DNS resolution/access before receiving an HTTP response. This is an environment/tooling limitation; it does not establish that the remote Preview is down or healthy.

Still outstanding:

- Safely make the owner-gated Preview workflow available on the default branch without exposing a push-to-Production deployment path.
- Dispatch the approved exact PR #30 candidate to isolated Preview only after the three Preview attestations.
- Verify the returned Preview URL and deployment identity in Cloudflare.
- Perform an owner-authenticated browser sign-in and an actual non-owner denial test.
- Run responsive, keyboard, zoom, screen-reader and network QA.
- Confirm Production Worker version, Production D1 and outbound/global pause state remain unchanged after Preview deployment.

## Decision

**Integrated Preview is not yet deployed.** Candidate CI, Preview schema and owner-only Access configuration have passed their available checks. The operational blocker is the absent owner-gated workflow on `main`, combined with the still-active push-to-Production workflow on `main`.

The next safe release-engineering step must be separately owner-authorized and isolate default-branch workflow safety from the integrated feature merge. No helper PR, `main` change, PR #30 merge, Production deploy, database write/migration, agent activation, live task enqueue or customer contact is authorized by a generic “continue”.

Do not bypass this gate with a direct Cloudflare deployment API call. Do not merge PR #30, modify `main`, deploy Production, activate agents, enqueue live tasks, or contact customers as part of this audit.


## Scheduler race-condition follow-up — 17 December 2026

A narrow manual Run now race was found during code review: if STOP ALL or an individual agent pause won after the route's optimistic pre-check but before its guarded task INSERT, D1 correctly inserted no task, but the route could return HTTP 500 when no prior idempotency-key row existed.

The candidate now re-reads the current global pause and agent enabled/status values when that no-task outcome occurs. If either safety gate is active, it returns the expected HTTP 409 `SCHEDULER_OR_AGENT_PAUSED`. The original SQL INSERT guard remains in place, so no task is created after pause. Unexpected failures while both gates remain open still return the internal 500 error.

Regression coverage: `tests/manualRunPauseRace.test.ts` (3 tests). Exact-head CI [#707](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50030756676) passed: dependency install, Worker/TypeScript type-check, **57 test files / 344 tests**, and Cloudflare build.

This correction is candidate-branch code only. It did not enqueue a task or modify D1. Production and Preview agent rosters remain disabled/paused; no deployment or customer contact occurred.

## Live Cloudflare deployment cross-check — 17 December 2026

A fresh read-only Cloudflare Workers API check was made after CI #709:

### Production Worker

- Worker: `autonomous-sales-hq`
- Latest deployment still serving traffic: `fba86e98-db68-48c0-87ac-4924181d65f0`
- Active Worker version: `227e334e-66fb-4663-9066-0f057461dae4`
- Traffic allocation: 100%
- Deployment timestamp: `2026-12-17T09:03:26.454159Z`
- Production script settings still bind the Production D1 database and static assets. The read returned no deployment mutation and no configuration change.

### Integrated Preview

- Preview: `harbour-table-demo`
- Stable URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev
- Latest Preview deployment remains #5: `b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297`
- Its source annotation remains `44565cac56fd22c2099d9d579de54b7ee0fc1977`, not the current PR #30 candidate.
- Preview deployment metadata continues to show `APP_ENV=preview`, the dedicated Preview D1, and the owner-only Access audience.
- The Preview resource's deployed timestamp remains `2026-12-16T06:42:22.618482Z`.

This confirms that the integrated candidate has not silently reached either Production or the existing Preview. The Worker deployment list, Worker settings, Preview resource and Preview deployment list were all retrieved using GET only. No D1 writes, Worker deployments, Preview builds or setting changes were performed.

Runtime HTTP health is still not established: previous direct health probes failed before receiving an HTTP response because of DNS/tool access errors. Cloudflare deployment metadata is not a substitute for an HTTP or authenticated browser health check.


## Release-gate regression and fresh runtime safety verification — 17 December 2026

### Candidate CI and code scope

- Exact PR #30 head: `5b8221acc7a19857783a9a68d0aba1b46d27dfa1`.
- CI [run #716](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50033856399) completed successfully on that exact head: dependency installation, Worker type generation/TypeScript check, unit tests, and Cloudflare build all passed.
- The only change after the prior CI-validated commit `e160045c5a26cff91e587b93f59cc6e2aecced5f` is a 32-line addition to `tests/previewDeployGuard.test.ts`; no runtime application code, release workflow, migration, or D1 schema was changed.
- The added assertions lock down rejection of stale/closed/merged/retargeted/forked PR #30 candidates, full SHA validation, dedicated Preview D1 and Access audience, Preview's no-Cron configuration, and post-deploy Cloudflare identity/binding verification.

### Fresh D1 safety snapshots

Read-only D1 Studio checks on 17 December 2026 returned zero rows written.

- Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`: all ten expected migration rows exist; `proposals.tax_evidence_ref` has the expected TEXT / NOT NULL / empty-string default shape; no queued or running tasks; zero enabled agents.
- Production D1 `dfbfb388-1e4a-454c-975f-9d66e3dc8428`: global agent pause and outbound pause remain true; ten registered agents, none enabled; no queued or running tasks; migration 0010 and `tax_evidence_ref` remain absent, as expected because Production was not migrated.

### Default-branch release blocker reconfirmed

A fresh direct GitHub contents read confirms that `main` still has the legacy `.github/workflows/deploy.yml` with `push: branches: [main]` and an un-gated `npx cf deploy --prebuilt` Production step. The Preview workflow is absent from `main` (404 for that path), and the candidate's safer manual owner-gated Production workflow is not yet on `main`.

The candidate branch contains:
- a manual-only, owner-gated Production workflow requiring separate owner and Production-schema attestations; and
- a manual-only, owner-gated Preview workflow requiring exact PR #30 SHA and all three Preview attestations.

Neither file has been copied or merged to `main`. A routine merge/push remains unsafe until the default-branch Production trigger is separately replaced with a safe gate. Do not bypass GitHub's default-branch workflow availability by invoking Cloudflare directly.

### Final state

- PR #30 remains open, Draft, and unmerged; current head is the SHA above.
- `main` remains `fa2facfa111e328976203c6d24caa770e34fff24` and is unprotected.
- Production Worker deployment remains `fba86e98-db68-48c0-87ac-4924181d65f0`, version `227e334e-66fb-4663-9066-0f057461dae4`, at 100% traffic.
- The existing Preview deployment remains the older Preview #5; the integrated PR #30 Worker is not deployed.
- No main-branch mutation, helper PR, PR merge, Production or Preview deployment, D1 write/migration, task enqueue, agent activation, or customer contact occurred in this update.

**Decision:** Candidate CI and Preview schema gates are green. Integrated Preview remains blocked solely by default-branch workflow safety/availability and pending interactive browser QA. Any change to `main` or creation of a default-branch safety PR remains a separate owner authorization boundary.


## Proposed workflow-only default-branch handoff — not authorized/executed

This is an implementation plan only. It does not create a branch or PR, change `main`, or approve a merge.

### Minimal change set

Prepare a separate workflow-safety PR based on the then-current `main` SHA, not on PR #30. Limit its file scope to:

1. Replace `.github/workflows/deploy.yml` with the candidate's manual-only owner-gated Production workflow. Remove the `push` trigger entirely. The workflow-dispatch job must remain disabled unless the exact owner account initiates/re-runs it and both Production-owner and Production-schema attestations are true.
2. Add `.github/workflows/preview-harbour-table.yml` from the audited candidate, retaining its manual-only owner gate, exact PR #30 full-SHA check, three Preview attestations, Preview-only deploy command, Cloudflare deployment identity/binding verification, and safe `/health` probe.
3. Add `tests/productionDeployGuard.test.ts` and `tests/previewDeployGuard.test.ts` so CI covers those workflow contracts. These tests are currently absent from `main`.
4. Make no application, migration, environment-secret, D1, Worker, or product changes.

### Required PR checks before workflow merge

- The PR diff contains only the four paths above.
- CI on the workflow-only PR passes: Worker type-check, all unit tests (including the two new workflow guard suites), and Cloudflare build.
- Static diff review confirms the Production workflow contains no `push` deployment trigger and the Preview workflow contains no Production deploy command or D1 migration command.
- Confirm the PR base is still the exact current `main`; inspect the final merge commit and verify that the resulting `main` has no push-to-Production trigger.
- Do not merge PR #30 as part of this safety-only change.

### After a separately approved workflow-only merge

Only when the owner explicitly approves that workflow-only PR merge:
- Confirm both workflows are now visible from default-branch `main`.
- Dispatch the Preview workflow from `main` with the exact then-current PR #30 head SHA and all three Preview attestations true. Re-check Preview ledger/schema read-only first; do not rerun migrations.
- Let the workflow deploy the isolated Preview, verify the Cloudflare deployment metadata and health result, then perform owner-authenticated and non-owner-denial browser QA.
- Keep the Production workflow undispatched; no Production schema or Worker action is part of this handoff.

**Authorization boundary:** prior approval for the Preview migration/deployment intent does not authorize creating or merging this workflow-only PR, changing `main`, or dispatching a workflow from `main`. A separate explicit owner instruction is required for those repository changes.


## Cloudflare Preview CLI/API contract verification — 17 December 2026

The candidate Preview workflow was cross-checked against Cloudflare's current official CLI and API documentation:

- Cloudflare documents `cf previews deploy --preview-name <name>` for CI, confirms that it builds with `isPreview=true`, and documents the JSON fields `preview_id`, `preview_urls`, `deployment_id`, and `deployment_urls`. The workflow uses the explicit stable name `harbour-table-demo` and parses those fields. See [Cloudflare CLI deploy a preview](https://developers.cloudflare.com/cf/projects/) and [cf previews deploy command reference](https://developers.cloudflare.com/api/tooling/previews/deploy/).
- Cloudflare's Preview Deployment GET response exposes the deployment ID, routable `urls`, an `env` binding map, and a `bindings` array. D1 bindings have type `d1` and canonical `database_id`; `id` is marked deprecated. See [Get Preview Deployment API](https://developers.cloudflare.com/api/workers/previews/deployments/methods/get/).
- The Preview workflow's binding assertion was hardened to check `APP_ENV` and `ACCESS_AUDIENCE` as `plain_text`, `DB` as `d1`, `ASSETS` as `assets`, and to prefer `DB.database_id` before the deprecated `DB.id`. The exact binding-name allowlist is still enforced.
- Regression tests also assert that the CLI JSON fields consumed by the workflow match the documented result names.

This validates the documented command and response contract statically. The Preview command has **not** been run against Cloudflare in this audit, and no deployment has been created. The updated workflow/tests are candidate-branch-only and require their new exact-head CI run before they can be considered validated.


## Final Preview deployment binding hardening and exact-head CI — 17 December 2026

### Corrective change

The Cloudflare API contract review resulted in a narrow candidate-only update to `.github/workflows/preview-harbour-table.yml`:

- Require `APP_ENV` and `ACCESS_AUDIENCE` to be `plain_text` bindings with the expected values.
- Require `DB` to be a `d1` binding and compare canonical `database_id` first, retaining deprecated `id` only as a compatibility fallback.
- Require `ASSETS` to be an `assets` binding.
- Keep the exact four-name binding allowlist and the exact deployment URL check.

The corresponding `tests/previewDeployGuard.test.ts` checks the canonical D1 expression, binding types, and documented CLI result keys.

### CI history and final result

- CI #719 and #720 initially failed because the test suite still expected the old D1 `id`-first expression. These were regression-test expectation failures; the deployment command was not executed.
- CI #721 ran against a docs commit that still included the stale expectation and failed for the same test mismatch.
- The test expectation was corrected. CI [#722](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50037511815) then passed on exact code/test commit `9fdc30972781c08d227e578d9ed80b332d3068a7`: Worker type-check, **57 test files / 350 tests**, and Cloudflare build all passed.

This records both the transient failed attempts and their superseding successful result; the earlier failures are not hidden.

No Preview CLI deployment was run. The updated workflow remains on the integration branch and cannot be dispatched until its controlled workflow-only default-branch handoff is separately authorized and safely completed.

## Candidate API and workflow safety expansion — 19 December 2026

### Exact verified application/test candidate

- Repository: `SyedHassanali24/autonomous-sales-hq`
- PR #30 remains Draft, open and unmerged.
- Application/test candidate: `e50daea3add840d15ac49bfa571a91f3216a26c4`.
- Exact-head CI: [run #50451248193](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50451248193) completed successfully.
- CI checks: dependency installation, Cloudflare Worker type generation/TypeScript check, Worker build, and complete test suite.
- Results: **63/63 test files and 380/380 tests passed**; the Worker HTTP integration suite contains **24 passing tests**.
- The latest verified code candidate is still candidate-branch-only. It has not been merged to `main`, deployed to Preview or Production, or used to contact a customer.

### Additional real Worker HTTP and local D1 coverage

The new HTTP integration scenarios verify:

1. First-owner bootstrap is single-owner under concurrent requests. The owner row, `owner_bootstrapped` setting and audit record commit in a single D1 batch; only one concurrent request succeeds.
2. Inbound conversation reads and ECHO draft creation are restricted by role. ECHO requires an active, evidence-backed permission for the exact contact, channel and purpose. Draft generation does not send or queue an outbound message.
3. CRM business detail redacts payment and consent evidence by role: Owner can inspect the evidence; Admin receives operational deal details without raw evidence references; Operator receives no deal rows or evidence references; Viewer is denied.
4. Privacy deletion preview is Owner-only and read-only. It reports counts and retention warnings without returning message bodies/contact details and without changing row or audit counts. Actual deletion remains unsupported.
5. Source registry entries start `under_review` with automation disabled. Manual research cannot be marked automatable. Automation is only accepted for an approved documented API with HTTPS terms. Creating/reviewing sources does not enqueue a task or fetch external websites.
6. Agency identity verification is Owner-only, requires an HTTPS evidence reference and both explicit owner confirmations, writes one auditable attestation, and clearly remains an owner-attested record—not third-party certification.
7. Scheduler resume reports the actual enabled dry-run agent count. A local Worker/D1 lifecycle test enables one dry-run SCOUT agent, resumes the scheduler, queues its read-only source-registry task, verifies role restrictions, then confirms STOP ALL cancels that task, disables the agent and preserves outbound pause.
8. Consent permission grants and withdrawals are exercised concurrently; each race produces only one state transition and one matching event/audit record.

All of the above are automated against the local Cloudflare Worker test runtime and local D1 test database. They are not live customer/Production actions.

### Release controls remain unchanged

- PR #30 remains Draft/open/unmerged.
- The default-branch `main` workflow still has the previously recorded push-to-Production trigger; the candidate's owner-gated Preview workflow is still not available from `main`.
- The integrated PR #30 Worker remains undeployed. No Preview deployment, Production deployment, migration, remote D1 write, agent activation, live task enqueue or customer outreach was performed.
- The previously recorded operational blocker remains: default-branch workflow safety/availability must be separately owner-authorized before integrated Preview can be dispatched. A generic continue instruction does not authorize changing `main`, merging a workflow-only PR or deploying Production.

This addendum changes documentation only; the application/test candidate referenced above is the exact commit validated by CI #50451248193.

## Team, catalog and scheduler API hardening — 19 December 2026

### Exact application/test candidate

- Candidate branch: `integration/sales-hq-owner-review-candidate`
- Exact application/test commit: `597323a786679aeac5fb61fd3bf0d4ceb6fb9083`.
- Exact-head CI: [run #50451995935](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50451995935) completed successfully.
- Result: **63/63 test files and 384/384 tests passed**; **28/28 Worker HTTP integration tests** passed.
- Checks included dependency installation, Worker type generation/TypeScript check, Worker build, and the full test suite.

### Additional scenarios verified against the Worker and local D1

- Team membership lifecycle: only Owner can create/change/disable teammates; email is normalized; duplicate identities are rejected; the active Owner record is protected; disabled teammates cannot authenticate; role/status changes are audited.
- Service catalogue: Admin can prepare drafts but cannot activate them or edit active services; Owner activation is required. Non-privileged users only see active services.
- Service packages: Admin can prepare packages for an active service, but only Owner can activate them; non-privileged catalog reads filter draft packages.
- Task cancellation: only Owner can cancel a queued task; the cancellation clears lease/claim fields; repeated cancellation conflicts and creates no duplicate audit record.
- Agency profile: only Owner can read/edit it; invalid credential-bearing website URLs are rejected without writes; a valid profile edit resets `identity_verified` to zero and closes the proposal-creation gate until a new evidence-backed Owner attestation is recorded.
- Pricing integrity: service creation and edits reject `price_min > price_max`. Service updates compare the stored status and price snapshot in the SQL UPDATE guard so stale concurrent edits conflict rather than silently overwriting a changed price range.

### Current release boundaries

This candidate remains on the integration branch. PR #30 is still Draft, open and unmerged. No workflow-only PR or `main` change was created; no Preview or Production deployment, remote D1 mutation, agent activation or customer contact was performed. The default-branch push-to-Production safety issue and Preview workflow availability remain the previously documented release blockers.

This section records the application/test commit above. The following documentation-only commit, if any, must not be represented as an independently re-tested application change.

## Default-branch workflow status correction — 19 December 2026

A fresh GitHub read on 19 December supersedes the earlier note that the Preview workflow was absent from `main`.

### Preview workflow availability

- Safety PR #32, “Safety-only: enable owner-gated integrated Preview deployment”, merged on 18 December 2026.
- Current `main` head at this audit: `9aafbecafe9c7706754119d8029ae7785af1162a`.
- `.github/workflows/preview-harbour-table.yml` is now present on `main`. It is manual-only and requires the owner account, exact open/unmerged PR #30 candidate SHA and all three Preview attestations.
- Therefore the previous *Preview workflow availability on default branch* blocker is resolved.

### Production push-trigger safety remains open

- The current `main` `.github/workflows/deploy.yml` still contains `push: branches: [main]` and the `npx cf deploy --prebuilt` Production deployment step.
- A normal push to `main` can therefore still enter the Production deployment job. This remains the unresolved default-branch release safety risk.
- `main` currently reports `protected=false`; required PR checks/branch protection are not established by this audit.

### Existing safety PR #31 is stale and not merge-ready

- PR #31 remains Draft/open/unmerged.
- Its base SHA is `fa2facfa111e328976203c6d24caa770e34fff24`, while current `main` is `9aafbecafe9c7706754119d8029ae7785af1162a`.
- Its head remains `20a8e41780a5ef99b94d12d73686533059bb8a04`; exact-head CI [#688](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50023852837) did pass.
- GitHub currently reports `mergeable=false` / `mergeable_state=dirty`. The PR predates the merge of #32 and its diff includes the same Preview workflow file now present on `main`; it must be reconciled with current `main` and re-reviewed before any merge decision.
- The PR #31 candidate Production workflow itself is manual-only, owner-gated, and contains a read-only Production D1 schema preflight. That historical CI pass does not make the stale PR mergeable or authorize a merge.

### Current Sales HQ application candidate

- PR #30 application/test commit: `597323a786679aeac5fb61fd3bf0d4ceb6fb9083`.
- Exact-head CI [#50451995935](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50451995935) passed: 63/63 test files, 384/384 tests and 28/28 Worker HTTP integration tests.
- PR #30 remains Draft, open and unmerged. Integrated candidate is not deployed to Preview.

No branch was rebased or updated, no PR merged/closed, no workflow dispatched, no Cloudflare deploy performed and no database/agent/customer state changed in this audit.

**Updated release decision:** Preview workflow availability is resolved. Integrated Preview deployment still requires the existing Preview-only approval/token gates and browser QA. Production remains protected only by a manual release workflow on the proposed safety branch—not on current `main`; remove the push-triggered Production path through a separately authorized, current-base safety change before treating ordinary merges as safe.

## Catalog input validation hardening — 19 December 2026

- Exact application/test commit: `f978ac0cf649bdc44407101800f51b9617761b83`.
- Exact-head CI: [run #50453021024](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50453021024) passed.
- Results: **63/63 test files and 384/384 tests passed**, including 28/28 Worker HTTP integration tests; typecheck and Worker build passed.
- Service creation now rejects non-integer/negative price inputs, inverted min/max ranges and unsupported currency codes rather than silently converting malformed prices to null or currency to PKR.
- Service-package creation now rejects malformed scope arrays/items, non-integer/negative delivery-day values, inverted delivery windows and unsupported currencies before any D1 insert/audit.
- The HTTP/D1 integration test verifies these invalid requests return 400 and create no service/package row.
- PR #30 remains Draft/open/unmerged; this work is candidate-branch-only. No deployment, remote D1 write, agent activation or customer outreach occurred.

## Discovery, source review and lead scoring HTTP/D1 verification — 19 December 2026

- Exact application/test commit: `f7b27049f1ada66d198e6e8ac600245e3bc25db6`.
- Exact-head CI: [run #50453442045](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50453442045) passed.
- Results: **63/63 test files and 387/387 tests passed**, including **31/31 Worker HTTP integration tests**; typecheck and Worker build passed.
- Discovery: operator can record an interaction; invalid/future dates and missing proposal-request evidence are rejected. A valid discovery only writes the discovery/event/audit records; no proposal or message is created.
- Source evidence: operator capture creates an `unverified` source. Viewer capture is denied; only Owner may review it. Concurrent review retries and later repeated identical reviews cannot create duplicate review events/audits.
- Lead scoring: every factor must be numeric 0–100 and all five evidence notes must be present. Invalid requests make no writes. A successful score writes the score, priority, event and audit, while creating no contact permission; contactability is explicitly not marketing consent.
- Source review race identified and fixed: an identical review status now returns `SOURCE_REVIEW_ALREADY_RECORDED` before any new audit/event write; the SQL update still checks the prior status to protect concurrent changes.
- PR #30 remains Draft/open/unmerged and this candidate has not been deployed. No remote D1 write, Production/Preview deployment, agent activation or customer outreach occurred.


## CLOSER and PULSE integration coverage plus CRM guidance — 19 December 2026

### Exact application/test candidate

- Candidate branch: `integration/sales-hq-owner-review-candidate`.
- Exact application/test commit: `e832a0c708a195484d64da987613be9033e32a44`.
- Exact-head CI: [run #50454674250](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50454674250) completed successfully.
- Results: **63/63 test files and 389/389 tests passed**, including **33/33 Worker HTTP/D1 integration tests**. Worker TypeScript/type generation and the Worker build also passed.

### Additional HTTP/D1 checks

- CLOSER summary: Owner, Admin and Operator can read the internal summary for a business with saved discovery; Viewer is denied. A business with no discovery returns `DISCOVERY_REQUIRED`. The read route creates no lead event or audit row.
- PULSE reminders: Owner, Admin and Operator can read the report; Viewer is denied. The HTTP/D1 test verifies Karachi-local `as_of`, overdue/due-today/upcoming counts, latest-discovery-only selection and unchanged event/audit counts.
- The PULSE regression fixture uses the schema-valid `phone_call` interaction enum. The exact-head passing run validates the corrected fixture.

### CLOSER is now visible in the CRM profile

- The React CRM business profile now requests CLOSER only after at least one saved discovery record exists.
- It renders the latest discovery's qualification, agreed next step, internal suggestions and limitations inside the business profile.
- This is internal-only guidance. Opening the profile or rendering CLOSER creates no proposal/task/message and does not contact a customer.
- Existing PULSE UI remains the read-only Follow-ups section; its date source is still the latest saved discovery per business.

### Current review and release gates

- PR #30 remains open, Draft and unmerged at the exact candidate commit above.
- PR #33 remains open, Draft and unmerged at `3b6b1ab6b2fef06c0a2b851cbf0ecd83757fc4d1`; GitHub reports it mergeable/clean. Its exact-head safety CI #50452825244 passed. It removes the push-triggered Production deployment from the proposed workflow and strengthens read-only D1 preflight checks, but it has not been merged.
- PR #31 remains stale and must not be merged as a substitute for PR #33.
- Current `main` remains `9aafbecafe9c7706754119d8029ae7785af1162a` and reports `protected=false`. The push-triggered Production workflow is still on `main` until an owner-authorized, reviewed safety change is merged.
- No Preview/Production deployment, remote D1 write/migration, branch-protection change, agent activation or customer outreach occurred in this work. AFSANA resources remain untouched.

This addendum records the exact application/test commit and verification above. Any later documentation-only commit must not be represented as an independently re-tested application change.


## CRM duplicate protection and stale-update HTTP regression coverage — 19 December 2026

### Exact application/test candidate

- Candidate branch: `integration/sales-hq-owner-review-candidate`.
- Exact application/test commit: `740e2df06e28ad112265707f206257d4213a83c6`.
- Exact-head CI: [run #50457826217](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50457826217) completed successfully.
- Results: **63/63 test files and 394/394 tests passed**, including **38/38 Worker HTTP/D1 integration tests**. Worker TypeScript/type generation and Worker build also passed.

### CRM safeguards and regression scenarios

- Business profile updates: HTTP/D1 coverage verifies permitted Operator updates, normalized business name, industry/city/priority, valid stage progression, one stage-change event and one audit. Viewer updates are denied; invalid priority changes are rejected without modifying the saved record or adding another audit.
- Duplicate business identities: profile edits that collide with an existing domain or normalized-name/city/country identity return `POSSIBLE_DUPLICATE`; the existing business remains unchanged and no event/audit is written.
- Stage compare-and-set: a local D1 trigger simulates a lost compare-and-set update. The route returns `PIPELINE_STAGE_CONFLICT` and writes neither a stage event nor an audit for the rejected transition. This is a local test-only trigger, not a migration or a live database change.
- Contact duplicate guard: the contact insert checks the same business for an existing normalized email or exact phone inside the D1 insert statement. Concurrent/repeated duplicate requests return `CONTACT_ALREADY_EXISTS`; only one contact, lead event and audit are created, and no permission record is implied.
- Blank channel normalization: empty/whitespace email and phone form values are stored as `NULL`, not empty strings. Regression coverage confirms distinct phone-only and email-only contacts can be recorded without false duplicate collisions.
- CLOSER remains visible in CRM profiles after discovery, and PULSE remains a read-only Follow-ups view. Neither produces outbound messages or automatically creates tasks/proposals.

### Release boundaries rechecked

- PR #30 remains open, Draft and unmerged at the exact candidate commit above.
- PR #33 remains open, Draft and unmerged; GitHub reports it mergeable/clean. Its exact-head safety CI #50452825244 passed.
- PR #31 remains stale; do not merge it instead of #33.
- Current `main` remains `9aafbecafe9c7706754119d8029ae7785af1162a` and reports `protected=false`. The push-triggered Production deploy workflow remains on `main` until an owner-authorized safety change is reviewed and merged.
- No Preview/Production deployment, remote D1 write/migration, branch-protection change, agent activation or customer outreach occurred. All D1 changes described above are confined to local automated test fixtures. AFSANA resources remain untouched.

This addendum records the exact application/test head and CI run. Documentation-only changes after this commit must not be represented as independently re-tested application changes.


## Reporting, task-monitor, scheduler and proposal-readiness HTTP verification — 19 December 2026

### Exact application/test candidate

- Candidate branch: `integration/sales-hq-owner-review-candidate`.
- Exact application/test commit: `4c638a1763abfdf417adb809411ed35cd899a3ae`.
- Exact-head CI: [run #50461005372](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50461005372) completed successfully.
- Results: **63/63 test files and 398/398 tests passed**, including **42/42 Worker HTTP/D1 integration tests**. TypeScript/type generation and Worker build also passed.

### Additional HTTP/D1 regression coverage

- Dashboard analytics and BEACON: Owner/Admin can read the reports; Operator/Viewer are denied. PKR/USD totals include only deals in `won` plus `verified` payment state. The fixture includes an unverified Won deal and a pending-payment deal to prove neither enters verified revenue. Report calls leave tasks, agent runs, audits and lead events unchanged.
- Task monitor: Owner/Admin access only. Running tasks sort before queued tasks and terminal history. The response contains typed summaries, not raw output/input JSON, customer message bodies, email addresses, lease/claim tokens, idempotency keys or internal error details. The route performs no writes.
- Agent configuration and scheduler status: Operator/Viewer are denied. Owner can inspect the configured timezone, schedule and quota. Admin sees a redacted schedule/quota and the safe default timezone. Scheduler status is readable to Owner/Admin; the test keeps the global pause enabled and verifies no task, audit or lead-event mutation.
- Proposal readiness: Owner/Admin can view only saved explicit proposal requests from confirmed decision-makers and active service packages. Operator/Viewer are denied. The readiness endpoint does not create a proposal, task, message, audit or lead event.

### Release boundaries rechecked

- PR #30 remains open, Draft and unmerged at the exact candidate commit above.
- PR #33 remains a separate open, Draft and unmerged Production-safety change; it has not been merged or dispatched.
- Current `main` remains `9aafbecafe9c7706754119d8029ae7785af1162a` and is still reported as `protected=false`. The push-triggered Production deploy workflow remains on `main` until an owner-authorized safety change is reviewed and merged.
- No Preview/Production deployment, remote D1 write/migration, branch-protection change, agent activation or customer outreach occurred. These new D1 assertions run only against local automated test fixtures. AFSANA resources remain untouched.

This addendum records the exact tested application/test head. Any following documentation-only commit is not an independently re-tested application change.


## Concurrent proposal approval and payment verification regression coverage — 19 December 2026

### Exact application/test candidate

- Candidate branch: `integration/sales-hq-owner-review-candidate`.
- Exact application/test commit: `1a8334d148a3c3d90350546f282456b4ed3035da`.
- Exact-head CI: [run #50461538764](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50461538764) completed successfully.
- Results: **63/63 test files and 399/399 tests passed**, including **43/43 Worker HTTP/D1 integration tests**. TypeScript/type generation and Worker build passed.

### Race-condition verification

- Concurrent payment verification: two Owner requests target the same pending deal. Exactly one returns success and marks the deal Won; the competing request returns a safe HTTP 409 conflict. Exactly one payment-verification event and audit are retained, and the business stage advances to Won.
- Concurrent proposal approval: two Owner approval requests target the same internal draft with the same reviewed tax evidence. Exactly one approval succeeds; the competing request is rejected as already approved or as a conditional-update race. Existing assertions confirm a single approval event and audit.
- The first concurrent payment test attempt exposed a test-only assumption: a losing request can be rejected either by the initial already-verified state check or by the conditional atomic update. Both are valid 409 responses. The assertion was corrected to accept both safe conflict codes; no Worker/application code change was required for this correction.
- All D1 operations in these tests use isolated local test fixtures. No remote data was changed.

### Release boundary

- PR #30 remains open, Draft and unmerged at the exact candidate commit above.
- PR #33 remains a separate Draft/unmerged Production-safety change.
- No Preview or Production deployment, remote D1 migration/write, agent activation, customer outreach or AFSANA change occurred.
- Current `main` has not been updated by these commits; automatic Production deployment and missing branch protection remain separate release gates.

This addendum records the exact candidate commit and passing run. Later documentation-only commits are not independently re-tested application changes.


## Current SCOUT migration 0011 release gate — 22 December 2026

This addendum supersedes earlier three-attestation / 0010-only statements in this record.

- Candidate PR #30 now contains migration \`0011_scout_overpass_adapter\`, exact Git blob SHA \`1a174c660442a9e1d306ff9499dc38cce0fc45c5\`.
- The last verified Preview D1 snapshot is still migrations 0001–0010 only. No migration 0011 write has been performed or authorized.
- The current candidate branch's Preview workflow adds a fourth required boolean, \`preview_migration_0011_applied\`, default false. It checks the exact ledger checksum, \`source_registry.adapter_id\` and \`adapter_enabled\`, tables \`scout_adapter_runs\`, \`scout_candidates\`, \`scout_source_daily_usage\`, and all four supporting indexes using SELECT/PRAGMA only.
- The new runbook \`docs/PREVIEW_MIGRATION_0011_SCOUT_OWNER_APPROVAL_RUNBOOK.md\` is prepared-only. Migration 0011 requires its own explicit Owner approval for Preview UUID \`5498bec6-1d49-4ce7-89c5-f61761670ad2\`. The runbook does not execute SQL.
- Successful Preview run #12 deployed older source commit \`0371d6a0dc8094ec3f6fe4dea95b1557c28e372a\`; it is not the current candidate. Its Access-gated health probe did not replace Owner-authenticated browser QA.
- The revised workflow is not yet on \`main\`; the current \`main\` workflow still has the older three-gate 0010-only design. PR #30 remains Draft/open/unmerged. No PR merge or redeploy was performed.
- The latest exact-head CI for the preceding application candidate \`ad0aae6\` passed 79/79 files and 573/573 tests. The subsequent workflow-gate/sync changes need their own exact-head CI success before validation is claimed.

