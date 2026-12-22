# Cloudflare deployment and release runbook

> **Current verified release state — 22 December 2026**
>
> - PR [#30](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) remains **Draft, open and unmerged**. The current integration branch has been synced with the latest `main` Preview safety fixes using a branch merge commit; this is not a PR merge. GitHub's mergeability result must be rechecked before any future release decision.
> - Latest exact-head candidate `e20e6b37fd73fb8276bd6d7aba3f7cad012ce91c` passed CI [#51032671920](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51032671920): **79/79 test files and 573/573 tests**, dependency audit **0 vulnerabilities**, TypeScript/Worker type generation and Cloudflare build all passed. This includes the Preview and Production migration 0011 gates, deployment-safety tests and release runbook updates.
> - Current candidate contains migration `0011_scout_overpass_adapter`, Git blob SHA `1a174c660442a9e1d306ff9499dc38cce0fc45c5`. Preview D1's last verified read-only ledger stops at 0010. Migration 0011 is **not verified or applied on Preview**.
> - Candidate branch workflow now requires four explicit attestations: Preview ledger reconciliation, migration 0010 applied, migration 0011 applied, and Preview deploy approval. It also read-only verifies the 0011 checksum, SCOUT adapter columns, three SCOUT tables and four indexes. This revised workflow is on the PR branch; `main` still has the older 0010-only gate until the separately approved PR change reaches `main`.
> - The successful integrated Preview deployment #12 used PR source commit `0371d6a0dc8094ec3f6fe4dea95b1557c28e372a`, not the current candidate. Stable Preview URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev. Unique deployment URL: https://9e9ae101-autonomous-sales-hq.eastwala12.workers.dev.
> - Preview #12 verified its deployed source and Preview D1/Access bindings through Cloudflare API. Its unauthenticated `/health` probe reached a Cloudflare Access challenge/deny; owner-authenticated browser health, non-owner denial, responsive, keyboard and accessibility QA remain pending.
> - Last read-only Preview D1 verification found migrations 0001–0010, with migration 0010 checksum `6c66ece7007e3283ccb6b5cadc6769c74d69cc67` and `proposals.tax_evidence_ref TEXT NOT NULL DEFAULT ''`. Do not replay 0010. Apply 0011 only after a separate explicit Preview-only Owner approval and exact artifact recheck; use `docs/PREVIEW_MIGRATION_0011_SCOUT_OWNER_APPROVAL_RUNBOOK.md`.
> - Production D1 remains at migrations 0001–0009; no Production migration 0010/0011, Production Worker release, PR merge, agent activation or customer outreach is authorized by this update.
- Candidate Production deployment workflow now separately requires Owner attestations for migrations 0010 and 0011, in addition to Owner release approval and complete schema verification. It read-only checks the SCOUT schema; Production remains at migrations 0001–0009, so these gates must remain false. Prepared-only runbook: docs/PRODUCTION_MIGRATION_0010_0011_OWNER_APPROVAL_RUNBOOK.md.
> - Ten agent roles remain paused/disabled, `agents_globally_paused=true`, `outbound_globally_paused=true`, and automation remains assisted. No real prospect discovery query or first sale has been executed/verified.

## Environment identities

| Environment | Worker / database | Verified state |
|---|---|---|
| Production | Worker `autonomous-sales-hq`; D1 `dfbfb388-1e4a-454c-975f-9d66e3dc8428` | Existing Worker deployment is live; D1 schema is 0001–0009 only. |
| Isolated Preview | Preview `harbour-table-demo`; D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2` | Last verified D1 schema is 0001–0010. Preview deployment #12 serves older PR source `0371d6a`; not the latest candidate. |
| Integrated candidate | PR #30 head on `integration/sales-hq-owner-review-candidate` | Exact current head `e20e6b3` passed CI #51032671920 (79 files / 573 tests, 0 audit vulnerabilities). Draft/open/unmerged; mergeable, not deployed to Preview. |

Production URL: https://autonomous-sales-hq.eastwala12.workers.dev/

## Workflows currently on main

### Deploy isolated Cloudflare Preview

`.github/workflows/preview-harbour-table.yml` currently on `main` has the earlier three-attestation gate for migration 0010. The current PR #30 branch adds a fourth, separate migration 0011 gate and expanded read-only preflight. **Do not dispatch the current main workflow for the new SCOUT candidate**: main's workflow does not yet require or verify migration 0011. The PR's revised workflow becomes active on main only after a separately approved PR merge.

The candidate workflow remains manual-only and Owner-gated. Once its revised version is on `main`, the job will require the exact current open PR #30 head and all four attestations:

- `preview_ledger_reconciled=true`
- `preview_migration_0010_applied=true`
- `preview_migration_0011_applied=true`
- `preview_deploy_approved=true`

Before deployment, the revised workflow performs read-only D1 checks for the exact 0001–0011 ledger, tax evidence column, SCOUT adapter columns, the three SCOUT tables and four supporting indexes. It does **not** apply D1 migrations. The Owner must separately approve and apply Preview-only migration 0011, then independently verify the schema and exact Git blob checksum. Runbook: `docs/PREVIEW_MIGRATION_0011_SCOUT_OWNER_APPROVAL_RUNBOOK.md`.

**Credential prerequisite**

The workflow uses the GitHub repository Actions secret `CLOUDFLARE_API_TOKEN`. The previous owner-dispatched attempt reached Cloudflare but received HTTP 403 on the D1 Query API. The read-only D1 preflight requires the account-level **D1 Read** permission for the Cloudflare account that owns the Preview database; Cloudflare lists D1 Read as an Account permission, not a per-database scope. The workflow uses HTTP POST to the D1 `/query` API for SELECT-only statements; D1 Write is not required for this preflight. For Worker Preview deployment and settings readback, use the legacy account-level **Workers Scripts Edit** permission or the replacement **Workers Editor** role at the Workers product scope. Do not add D1 Write solely for SELECT/PRAGMA preflight queries.

Update the secret only in GitHub repository → Settings → Secrets and variables → Actions. Never paste a token in chat, issues, logs or source code. A non-empty secret does not prove its permissions. Re-run the workflow only after the token has been reviewed and the owner explicitly approves the isolated Preview deployment.

**Owner dispatch sequence**

1. Open GitHub Actions → Deploy isolated Cloudflare Preview and select branch `main`.
2. Supply a release reference and the exact current PR #30 head SHA shown on the PR page.
3. After the revised workflow is active on `main`, set the three schema attestations true only after independently checking the 0002–0009 ledger reconciliation, migration 0010, and migration 0011 separately; set `preview_deploy_approved` true only for a separate explicit Preview deployment approval.
4. Review the run logs. A failed preflight is not a deployment; do not bypass it with direct uploads or a version-preview URL.
5. Record the resulting deployment SHA and URLs, then perform authenticated owner QA and role-denial checks.

Do not reuse any SHA recorded in this runbook. Immediately before dispatch, re-read PR #30 and copy the exact current 40-character head SHA from GitHub; the Preview workflow rejects stale candidates.

### Deploy to Cloudflare (Production)

`.github/workflows/deploy.yml` on `main` is manual-only and requires the owner account plus explicit `owner_approved` and `production_schema_verified` attestations. It also requires a merged PR number, release reference and exact main commit. No ordinary push to `main` starts Production deployment.

**Do not dispatch Production for the current PR #30 candidate.** Production D1 is missing migrations 0010 and 0011, including the `tax_evidence_ref` column and SCOUT adapter tables. Preview approval does not authorize Production schema changes. Production release requires a separate owner-approved schema plan, exact schema/ledger verification, reviewed code merge, and explicit Production release approval.

## Database schema gates

### Preview — verified

Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2` has exactly migrations 0001–0010. Migration 0010 checksum:

`6c66ece7007e3283ccb6b5cadc6769c74d69cc67`

The `proposals.tax_evidence_ref` column is `TEXT NOT NULL DEFAULT ''`. Latest read-only checks returned zero rows written. Do not repeat migration 0010 or ledger writes.

### Production — migrations 0010 and 0011 not applied

The candidate Production workflow has separate false-by-default inputs for migration 0010 and migration 0011. Its read-only preflight verifies the complete 0001–0011 ledger, tax-evidence column, SCOUT adapter columns, three SCOUT tables, all 42 required SCOUT table columns and four indexes. It performs no SQL writes or migrations. The workflow remains on PR #30 until a separate Owner-reviewed PR merge; it does not authorize either migration. See docs/PRODUCTION_MIGRATION_0010_0011_OWNER_APPROVAL_RUNBOOK.md.

Production D1 `dfbfb388-1e4a-454c-975f-9d66e3dc8428` has migrations 0001–0009. The `tax_evidence_ref` column, SCOUT adapter schema and migration ledger rows 0010/0011 are absent. No Production migration is authorized by this runbook.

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
