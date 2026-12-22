# Cloudflare deployment

## Current verified release state — 21 December 2026

This section supersedes all older status notes below where they conflict.

- Current main: b50a9ca15d54f700f59e285a9a2fe421b2a01283.
- PR #33 (Production workflow safeguards) is merged. The active Production workflow on main is manual-only and owner/schema gated; routine pushes do not deploy Production.
- PR #30 (integrated application candidate) remains open, Draft and unmerged at 0fb4fc40deb319573170e899d988c7940b5d55e4. Exact-head CI #50757652338 passed 72/72 test files and 506/506 tests, TypeScript/Worker checks, Cloudflare build and locked dependency audit with 0 vulnerabilities.
- PR #34's Preview D1 preflight diagnostics are merged into main; the current Preview workflow reports Cloudflare's HTTP status and structured error body for a rejected D1 read.
- The integrated PR #30 Worker has not been deployed to the isolated Preview. The existing Harbour Table Preview #5 is an older demo deployment and is not the integrated candidate.
- An earlier owner-dispatched Preview run failed at the read-only D1 query with HTTP 403. A non-empty GitHub secret does not prove it has the required permissions. `CLOUDFLARE_API_TOKEN` needs the **account-level** `D1 Read` permission for Cloudflare account `eb104cb2498331e8ace489bbf746dc15`; D1 Read is not a per-database scope. For Preview Worker deployment, the token also needs Workers deployment access; the existing account-level `Workers Scripts Edit` grant is the legacy equivalent of Workers `Editor`. This SELECT-only preflight does not require `D1 Write`. Never paste the token into chat.
- Preview D1 contains migrations 0001–0010; Production D1 contains 0001–0009 only. Migration 0010 is Preview-only and must not be applied to Production without separate explicit approval.
- GitHub branch metadata reports main as protected=false; no rulesets were returned. Configure branch protection and required CI directly in Settings → Branches. Do not treat workflow gates as branch protection.
- No Production deployment/migration, agent activation or customer contact was performed by the PR #33 merge or PR #34 diagnostics change.

### Safe release order

1. Configure and verify main-branch protection and the required quality CI status directly in GitHub Settings → Branches.
2. Resolve the GitHub Actions Cloudflare token's D1 Read and Workers deployment permission/scope issue.
3. Keep PR #30 Draft until the exact integrated Preview deployment succeeds and the Owner completes authenticated desktop/mobile QA.
4. Dispatch the Preview workflow only on main, as the repository owner, with the exact current PR #30 head and all three Preview attestations true.
5. Keep Production separate. Do not dispatch Production for PR #30 while Production D1 is missing migration 0010. Any Production schema migration requires its own explicit approval.


## Current verified release state — 21 December 2026

This dated note supersedes older status statements in this runbook where they conflict.

- Production `main` is at `9aafbecafe9c7706754119d8029ae7785af1162a`. Its live `.github/workflows/deploy.yml` still has a `push: branches: [main]` trigger and can deploy Production when a commit reaches `main`.
- GitHub branch metadata currently reports `protected=false` and required-status-check enforcement `off`; the repository rulesets API returned no rulesets. The separate classic branch-protection endpoint was not readable (HTTP 403). Treat `main` as **unprotected** until the Owner configures branch protection and required checks directly in GitHub Settings → Branches.
- PR #33 (`safety/current-main-production-manual-only-2026-12-19`) is open, Draft and unmerged at `65a49ef01da32d84345d6ba4c49eb0aa299660d9`. Exact-head CI [#50750176211](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50750176211) passed **70/70 tests in 17/17 files**, type-check/build, and dependency audit with **0 vulnerabilities**. It checks that a Production release is the exact current `main` HEAD at workflow start and immediately before upload. The Preview workflow dry-runs the isolated Preview command and rechecks that PR #30 still points to the exact approved open candidate immediately before Preview upload.
- PR #30 (`integration/sales-hq-owner-review-candidate`) is open, Draft and unmerged at `c548fd3776ad8e5693ea782f7513e313439f9827`. Exact-head CI [#50748885415](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50748885415) passed **492/492 tests in 71/71 files**, type-check/build, and dependency audit with **0 vulnerabilities**.
- PR #33's replacement Production workflow is manual-only and owner-gated. It pins the exact merged PR commit, requires it to equal the current `main` HEAD, checks again immediately before upload, and verifies Production D1 with read-only queries. It does not apply migrations. The manual-only workflow changes are **not active on `main` until PR #33 is merged**.
- Production D1 has migrations **0001–0009 only**. The `tax_evidence_ref` column and migration 0010 are not present in Production. Migration 0010 was separately approved and verified on the isolated Preview database only; that approval does not authorize a Production migration.
- The integrated PR #30 Preview workflow is manual-only, owner-gated, verifies the exact open PR #30 head, checks Preview D1 ledger/schema, then runs a Preview deploy dry-run before any upload. It is not yet active on `main`; the integrated PR #30 Worker has not been deployed to Preview. The older named Harbour Table Preview #5 is demo-only and is not proof of the integrated Worker running.
- No merge, Production/Preview deployment, Production migration, agent activation or customer contact was performed for this status refresh.

### Safe release order

1. The owner verifies/configures `main` branch protection and required CI directly in GitHub Settings → Branches. The workflow YAML is not a substitute for branch protection.
2. The owner reviews PR #33 and separately decides whether to merge it. Once merged, verify the new manual-only Production workflow is the active file on `main`; do not dispatch it.
3. Only then consider syncing PR #30 with current `main` and rerunning exact-head CI. Keep the integrated Worker Preview release separate from Production.
4. Do not dispatch the Production workflow for PR #30 while Production is missing migration 0010. Any Production migration needs its own explicit approval; Preview-only approval is not reusable.
5. Dispatch the integrated Preview workflow only after its exact PR #30 head, Preview ledger/schema and three owner attestations are all verified and the owner explicitly approves that Preview deployment.


## Current production state — verified 2026-12-15

- Worker: `autonomous-sales-hq`.
- Production URL: https://autonomous-sales-hq.eastwala12.workers.dev/
- Static Assets are attached to the Worker.
- D1 database: `autonomous-sales-hq` (APAC), bound as `DB`.
- Cloudflare Access application exists for this Worker.
- Access uses Email One-Time PIN and a 12-hour session.
- The current Access Allow policy is owner-only. Do not broaden it to Everyone.
- D1 currently contains 30 application tables, 10 seeded agents, five researched business records and five contact records.
- The latest main commit's CI and Deploy to Cloudflare workflows both completed successfully on 2026-12-15.
- All agents remain disabled and global outbound remains paused.

This confirms that the dashboard foundation is deployed and protected. It does **not** mean the first-sale workflow is complete or that automated outreach is enabled.

## GitHub deployment workflow

1. Open the repository's GitHub Actions tab.
2. Select `Deploy to Cloudflare`.
3. Run the workflow on `main` when an intentional production release is ready.
4. Confirm type-check, tests, build, dry run and deployment all pass.
5. Verify the production Worker URL and sign-in after deployment.

**Important current-state distinction:** the `main` branch still has its existing push-triggered Production workflow until PR #33 is merged. The replacement workflow in PR #33 makes Production manual-only; do not assume that protection is active before that change is merged.

## GitHub secret and token handling

- The workflow uses the repository Actions secret `CLOUDFLARE_API_TOKEN`.
- Never commit an API token, put it in source code, or send it in chat.
- The Cloudflare account ID is pinned in `cloudflare.config.ts`; a separate account-ID secret is not required.
- Use the least-privilege token that supports the existing Worker deployment. Do not grant R2, KV, zone/DNS, billing or unrelated permissions.
- If the secret needs rotation, update it in GitHub repository → Settings → Secrets and variables → Actions. Do not paste the token into an issue or commit.

## Access and membership

- Keep the existing Cloudflare Access application and owner-only Allow policy in place.
- Do not create an Everyone policy or expose the private workspace publicly.
- Staff access requires both the appropriate Cloudflare Access allow-list entry and an active D1 membership/role.
- Remove access from both layers when a staff member should no longer enter the workspace.
- Keep the app's D1 role/permission checks in addition to the Cloudflare Access gate.

## Release and sales-safety gates

- The current deployment is a supervised operations workspace, not an autonomous mass-outreach system.
- All ten agents are seeded but paused; global outbound is disabled.
- Public business contact details are not marketing consent.
- Do not activate email, WhatsApp, follow-up or any outbound channel until channel-specific permission evidence, suppression checks, owner approval and end-to-end tests are implemented and verified.
- Do not publish or quote the Restaurant Digital Starter until the owner approves its exact scope, price, delivery capacity, payment/cancellation terms, support boundary, business identity and applicable tax treatment.
- The draft PKR 45,000 / 10–14 working-day values are planning placeholders only.
- A proposal is not a sale. Count revenue only after accepted scope and independently verified cleared payment.

## First-sale readiness

The current CRM contains five researched business records and five contact records, but no discovery records, contact permissions, conversations, proposals or deals as of the latest live D1 audit on 2026-12-15.

Follow:
- `planning/RESTAURANT_OFFER_APPROVAL_CHECKLIST.md` before activating or quoting the offer.
- `planning/FIRST_SALE_PLAYBOOK.md` for discovery, permission evidence, qualification, proposal review, acceptance, payment verification and delivery handover.

The immediate next real-world step is one respectful discovery conversation with an owner or authorized manager. Record only customer-confirmed facts and channel-specific permission evidence. If the customer is not interested or permission is unclear, stop and record that outcome.


## Production release gates in PR #33

The pending safety change in PR #33 is designed to replace the current push-triggered Production workflow. Its target behavior is:

- Only `workflow_dispatch` on `main`; no push or pull-request deployment trigger.
- Dispatch and re-runs must be initiated by the repository owner account `SyedHassanali24`.
- Both explicit inputs `owner_approved` and `production_schema_verified` must be true; both default to false.
- The workflow validates the merged PR number and exact 40-character merge commit SHA, confirms that commit is still an ancestor of current `main`, then checks out that exact commit.
- Before deployment it runs the locked dependency audit, type check, tests, build, and read-only Production D1 ledger/schema checks. The D1 checks must report zero rows written.
- It performs a Cloudflare dry run before deploying, then reads back the Worker settings and verifies the Production D1, Access audience, environment and rate-limit bindings.

These gates are not active on `main` until PR #33 is merged. Do not use a manual dispatch as a substitute for a reviewed release approval.

## Main-branch protection — repository setting required

Branch protection is separate from workflow YAML. On 2026-12-21, the connected GitHub view returned no repository rulesets, but the classic branch-protection endpoint could not be read with the available integration permission. Therefore, the actual protection status is **unverified here**. Confirm it directly in GitHub repository **Settings → Branches** before treating required checks as enforced:

1. Add a branch ruleset targeting the branch name `main`.
2. Require a pull request before merging. Keep required approvals at zero only if the repository remains single-owner and no independent reviewer is available; a second reviewer is preferable for production-sensitive changes.
3. Require the `quality` status check from the `CI` workflow.
4. Require conversation resolution before merging.
5. Block force pushes and branch deletion.
6. Do not add routine bypass actors. Keep any emergency bypass explicit, restricted and auditable.

After saving, verify the ruleset applies to `main` and that a test PR cannot merge while `quality` is pending or failed. A green check on a PR does not itself mean the branch rule is enabled.

## Integrated Preview release sequence

A manual, owner-gated `Deploy isolated Cloudflare Preview` workflow already exists on `main` from the earlier Preview workflow change. Do not describe that workflow as absent. The current `main` copy is an earlier, less-hardened version of the integrated-candidate workflow.

The matching workflow versions in PR #30 and PR #33 add the following release checks to that existing workflow:
- locked dependency installation and a high/critical vulnerability audit;
- explicit zero-rows-written assertions for both read-only Preview D1 schema/ledger queries;
- verification of the Preview-only edge/member rate-limit namespaces and budgets in source and in the deployed Worker bindings;
- the same owner-only manual dispatch, exact current open PR #30 head check, Preview schema checks, no-Cron configuration check, and health probe.

Use the hardened version only after its workflow update is integrated into `main`; do not dispatch the older `main` copy as a substitute for those additional checks. The current Preview workflow does not apply migrations. The Preview migration ledger must already match migrations 0001–0010, and the Preview Access, D1 and rate-limit bindings must remain isolated from Production. After the workflow update reaches `main`, an owner dispatch must still supply the exact current PR #30 head and all three Preview attestations.

A Preview health response may be Access-gated. In that case complete the owner-authenticated browser check; do not treat an Access challenge as proof that application login succeeded.

## Preview-only migration approval boundary

Migration 0010 (`0010_proposal_tax_evidence`) was explicitly approved for the isolated Preview D1 database only. That approval does **not** authorize applying migration 0010 to Production, changing the Production D1 ledger, or deploying a Worker that requires the new Production column.

The PR #33 Production workflow deliberately performs read-only checks for the exact Production migration ledger and `proposals.tax_evidence_ref` column, and it requires zero rows written. If Production does not already match the expected schema, the release must stop. Do not bypass this check, and do not add migration execution to the deploy workflow. A separate, explicit owner approval and a controlled Production-only migration plan are required before any Production schema change. Until then, Production remains outside the migration 0010 scope.

## Required PR integration order

Do not merge PR #30 while the current `main` branch still contains the push-triggered Production workflow. A merge of PR #30 to `main` before the Production workflow is made manual-only could trigger a Production Worker deployment.

Use this sequence only after the owner has reviewed and approved each relevant step:

1. Configure and verify the `main` branch ruleset described above, including the `quality` check.
2. Review PR #33 and confirm its exact latest-head CI is green. Integrate PR #33 first so the `main` Production workflow no longer has a `push` trigger.
3. Verify the workflow file on `main` now has only the owner-gated manual Production release trigger. Do not dispatch it; its approval inputs must remain false unless a separate Production release is intentionally approved.
4. Update PR #30 from the new `main` head. Resolve the shared workflow files by retaining the reviewed PR #33 hardened versions, then rerun CI against the exact resulting PR #30 head.
5. Keep PR #30 unmerged until its application changes have received their own review. Only then use the owner-gated Preview workflow with the exact current PR #30 head and the three Preview attestations.

This order is a safety dependency, not permission to merge either PR or to deploy. Preview deployment remains separate from Production and does not execute database migrations.
