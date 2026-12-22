# Cloudflare deployment and release runbook

> **Current verified release state — 22 December 2026**
>
> - PR [#30](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) is open, Draft, unmerged and mergeable. Current exact PR head: `5939fd4f09482aeaf9263187f81ee2472f63637b` (129 changed files); exact-head CI #1120 passed all quality steps ([run](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50991471885)).
> - Application-code commit `770843cddda4cadc9d57b1053c39cf999c4a7bb5` passed exact-head CI #1116: **76/76 test files, 529/529 tests**, zero high/critical dependency vulnerabilities, Worker/TypeScript type generation, Cloudflare build and D1 integration tests all passed ([run](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50983788976)).
> - Latest PR #30 exact-head CI #1120 for `5939fd4f09482aeaf9263187f81ee2472f63637b` passed dependency audit, TypeScript/Worker type generation, Cloudflare build and unit/D1 integration tests. The exact-head run validates the current documentation/release state on top of the already-tested application code; it does not prove deployment or commercial readiness ([run](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50991471885)).
> - Both `.github/workflows/preview-harbour-table.yml` and `.github/workflows/deploy.yml` are present on `main`. They are manual-only and owner-gated. Production deploy has no routine `push` trigger.
> - The active Production Worker is an earlier deployment (deployment `9cf5ba98-bd66-440f-baac-c872312cddbf`, version `b35eb0f9-bf8f-4d49-8292-704e770ee878`, 100% traffic). It is **not** the PR #30 integrated candidate.
> - Production D1 has migrations 0001–0009 and does not have `proposals.tax_evidence_ref`. Preview D1 has migrations 0001–0010; migration 0010 checksum is `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`, and `proposals.tax_evidence_ref` is `TEXT NOT NULL DEFAULT ''`. Preview 0010 is already applied; do not reapply it.
> - The existing `harbour-table-demo` Preview's latest known deployment is #5, source `44565cac56fd22c2099d9d579de54b7ee0fc1977`. It is an older demo and is **not** integrated PR #30 QA.
> - Integrated Preview dispatch #7 (18 December) stopped at the read-only D1 preflight with HTTP 403. The secret was non-empty, but the token was not authorized for the D1 Query request. Before another dispatch, verify that the GitHub Actions secret `CLOUDFLARE_API_TOKEN` contains a currently valid token with Account-level **D1 Read** and the required Workers deploy permission (**Workers Scripts Edit** or **Workers Editor**). The previously configured token was recorded with a 22 December 2026 expiry; its current validity must be checked by the owner.
> - Production read-only audit on 22 December found five businesses, five contacts, zero permission records, zero discoveries, conversations, proposals or deals; all ten agents are paused, zero are enabled, zero task rows exist, global pauses are true and automation mode is assisted.
> - A live read-only Preview D1 snapshot on 22 December confirmed migrations `0001`–`0010`, ten seeded roles, zero non-paused enabled agents, `agents_globally_paused=true`, `outbound_globally_paused=true`, `automation_mode="assisted"` and zero task rows (`rowsWritten=0`). This verifies Preview D1 only; it does not mean the PR #30 Worker is deployed there.
> - The Cloudflare live Worker architecture read on 22 December confirmed Production remains on deployment `9cf5ba98-bd66-440f-baac-c872312cddbf` / version `b35eb0f9-bf8f-4d49-8292-704e770ee878` at 100% traffic; this is not the PR #30 candidate.
> - The connected Cloudflare OAuth session cannot read the API-token inventory (`GET /user/tokens` returned 403 because no API Tokens Read OAuth scope is available). This does not inspect or validate the GitHub Actions secret; the owner must check `CLOUDFLARE_API_TOKEN` in GitHub Settings.
> - No integrated Preview deployment, authenticated browser QA, Production schema migration, Production release, agent activation or customer outreach is established by these checks.

## Environment identities

| Environment | Worker / database | Verified state |
|---|---|---|
| Production | Worker `autonomous-sales-hq`; D1 `dfbfb388-1e4a-454c-975f-9d66e3dc8428` | Existing Worker deployment is live; D1 schema is 0001–0009 only. |
| Isolated Preview | Preview `harbour-table-demo`; D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2` | D1 schema is 0001–0010. Existing Worker deployment #5 is stale demo code, not PR #30. |
| Integrated candidate | PR #30 head on `integration/sales-hq-owner-review-candidate` | Exact PR head `5939fd4f09482aeaf9263187f81ee2472f63637b` passed CI #1120. Application code baseline `770843cddda4cadc9d57b1053c39cf999c4a7bb5` passed CI #1116. Not deployed to Preview. |

Production URL: https://autonomous-sales-hq.eastwala12.workers.dev/

## Workflows currently on main

### Deploy isolated Cloudflare Preview

`.github/workflows/preview-harbour-table.yml` on `main` is manual-only. The job requires dispatch from `main` by the repository owner, the exact current open PR #30 head, and all three explicit attestations:

- `preview_ledger_reconciled=true`
- `preview_migration_0010_applied=true`
- `preview_deploy_approved=true`

It performs read-only Preview D1 ledger/schema checks, verifies Preview-specific source configuration, installs locked dependencies, runs type-check/tests/build, dry-runs the Preview deployment, rechecks the exact PR head, then deploys and verifies Preview bindings. It does **not** apply D1 migrations. Do not use the older Harbour Table demo deployment as a substitute for this workflow.

**Credential prerequisite**

The workflow uses the GitHub repository Actions secret `CLOUDFLARE_API_TOKEN`. The previous owner-dispatched attempt reached Cloudflare but received HTTP 403 on the D1 Query API. The read-only D1 preflight requires the account-level **D1 Read** permission for the Cloudflare account that owns the Preview database; Cloudflare lists D1 Read as an Account permission, not a per-database scope. The workflow uses HTTP POST to the D1 `/query` API for SELECT-only statements; D1 Write is not required for this preflight. For Worker Preview deployment and settings readback, use the legacy account-level **Workers Scripts Edit** permission or the replacement **Workers Editor** role at the Workers product scope. Do not add D1 Write solely for SELECT/PRAGMA preflight queries.

Update the secret only in GitHub repository → Settings → Secrets and variables → Actions. Never paste a token in chat, issues, logs or source code. A non-empty secret does not prove its permissions. Re-run the workflow only after the token has been reviewed and the owner explicitly approves the isolated Preview deployment.

**Owner dispatch sequence**

1. Open GitHub Actions → Deploy isolated Cloudflare Preview and select branch `main`.
2. Supply a release reference and the exact current PR #30 head SHA shown on the PR page.
3. Set the two schema attestations true only after independently checking the Preview ledger and column; set `preview_deploy_approved` true only for an explicit Preview deployment approval.
4. Review the run logs. A failed preflight is not a deployment; do not bypass it with direct uploads or a version-preview URL.
5. Record the resulting deployment SHA and URLs, then perform authenticated owner QA and role-denial checks.

Current exact candidate SHA at the latest verification: `22d9e5f5c0ad2b79599378a4d166ccd0c2feb50a` (exact-head CI #1119 passed). Re-read PR #30 immediately before any owner-dispatched Preview run; do not reuse this SHA if the PR head has changed.

### Deploy to Cloudflare (Production)

`.github/workflows/deploy.yml` on `main` is manual-only and requires the owner account plus explicit `owner_approved` and `production_schema_verified` attestations. It also requires a merged PR number, release reference and exact main commit. No ordinary push to `main` starts Production deployment.

**Do not dispatch Production for the current PR #30 candidate.** Production D1 is missing migration 0010 and the `tax_evidence_ref` column. Preview approval does not authorize Production schema changes. Production release requires a separate owner-approved schema plan, exact schema/ledger verification, reviewed code merge, and explicit Production release approval.

## Database schema gates

### Preview — verified

Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2` has exactly migrations 0001–0010. Migration 0010 checksum:

`6c66ece7007e3283ccb6b5cadc6769c74d69cc67`

The `proposals.tax_evidence_ref` column is `TEXT NOT NULL DEFAULT ''`. Latest read-only checks returned zero rows written. Do not repeat migration 0010 or ledger writes.

### Production — migration 0010 not applied

Production D1 `dfbfb388-1e4a-454c-975f-9d66e3dc8428` has migrations 0001–0009. The `tax_evidence_ref` column and migration 0010 ledger row are absent. No Production migration is authorized by this runbook.

If the owner separately approves a Production migration in the future, use a dedicated reviewed procedure. It must verify the exact merged migration file SHA, establish a recovery point, apply only the one-column `ALTER TABLE`, insert the exact migration ledger checksum as a separate operation, then independently verify the column and ledger before any Worker release. Safety reminder: do not run a blanket `cf d1 migrations apply` against either existing database. The application's `schema_migrations` ledger is separate from the Cloudflare CLI bookkeeping table; a blanket apply could replay already-applied SQL. Do not blindly replay earlier migrations or run a blanket migration apply against this existing database.

## Post-deployment QA checklist

Do not treat a successful build, deployment API response, or Access challenge as proof that the application works. For the integrated Preview, the owner should verify:

- Owner sign-in through the Preview Access application and successful app membership.
- A non-owner is denied; existing Production Access remains separate.
- CRM, services, discovery, proposals and permissions pages load and handle validation/errors correctly.
- Desktop, mobile and tablet layouts; keyboard navigation, visible focus, zoom and screen-reader labels.
- Network/API failures, asset loading, health endpoint and rate-limit behavior.
- Read-only D1 audit after QA confirms no unintended records or state changes.

The integrated Preview health probe is not a substitute for authenticated browser QA. Keep Preview and Production URLs, Access audiences and D1 databases separate.

## Sales and automation readiness

The current ten role handlers are deterministic internal-only workflows/readiness checks, not ten fully autonomous AI agents. There is no active LLM/provider integration, automated external prospect discovery, live research adapter, connected inbox or outbound email/WhatsApp sender. ECHO prepares internal drafts only.

All ten agents remain disabled/paused. Global agent and outbound pauses are true; automation mode is assisted. No tasks are recorded. The Production CRM has five businesses and five contacts, but no permission evidence, discovery records, conversations, proposals or deals. No first sale has been verified.

Before any commercial launch, the owner must approve the agency/trading identity, tax treatment, exact service scope, delivery capacity, price, payment/cancellation/support terms and contact permissions. The PKR 45,000 / 10–14 working-day Restaurant Digital Starter values are planning placeholders, not an approved quote or commitment.

## Branch protection and secrets

- Configure GitHub Settings → Branches with protection/rules requiring the CI quality check. Current GitHub metadata reports `main` as unprotected.
- Keep API tokens in GitHub Actions secrets only. Never commit, print, paste or expose them.
- Do not enable agents, unpause outbound, run customer messaging, process payments or create a live sale as part of deployment QA.
- This repository is separate from AFSANA; do not change AFSANA resources as part of Sales HQ work.
