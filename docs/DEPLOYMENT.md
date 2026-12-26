> **Current verified release state — 25 December 2026**
>
> - PR [#30](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) remains **Draft, open and unmerged**. The last fully CI-verified PR head before this documentation-only status refresh was `682a4fb3c2c4851f9158943f94dcb31f65e2075e`. GitHub reports mergeable; formal human reviews: **0**; requested reviewers: **0**; inline review threads: **0**.
> - Exact-head CI [#1443](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51759458925) completed successfully on that exact SHA: **80/80 test files, 680/680 tests, 0 npm audit vulnerabilities**, TypeScript/Worker type generation and Cloudflare Worker build all passed.
> - The candidate branch probes the mounted API health route `/api/health` in both release workflows. The Owner Preview QA checklist uses the same route; do not test the unmounted root `/health` path.
> - The current PR #30 candidate is **not deployed** to Preview or Production. Native Preview deployment #7 still runs older source `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a`; Production remains on its existing deployment/version. A successful CI run is not a deployment or a live health check.
> - Preview D1 remains at migrations 0001–0010; Production D1 remains at 0001–0009. Migration 0011 and SCOUT adapter schema remain absent from both. Preview has `proposals.tax_evidence_ref TEXT NOT NULL DEFAULT ''`; Production does not yet have that column. The recorded D1 audit used SELECT/PRAGMA only and reported `rows_written=0`.
> - Preview Access configuration was read-only checked for one exact-Owner Allow policy and Email One-Time PIN. Owner login, non-Owner edge denial, and full mobile/desktop browser QA remain **NOT RUN**.
> - The manual Production workflow in this candidate requires separate Owner attestations, a merged same-repository PR at exact `main` HEAD, and an independent human approval of the exact PR head. The candidate Preview workflow has four false-by-default Owner attestations and a read-only D1 preflight; neither workflow applies migrations automatically.
> - GitHub ruleset results were empty and the classic branch-protection endpoint returned 403 to the connected integration. Therefore branch-protection state is **unverified**; do not claim that `main` is protected or unprotected without checking repository Settings directly.
> - Ten seeded role handlers remain paused/disabled; global agent and outbound pauses are true and automation is assisted. No live SCOUT query, provider request, agent activation, scheduler execution or prospect contact occurred. No first sale is verified. AFSANA remains untouched.
>
## Environment identities

| Environment | Worker / database | Verified state |
|---|---|---|
| Production | Worker `autonomous-sales-hq`; D1 `dfbfb388-1e4a-454c-975f-9d66e3dc8428` | Existing Worker deployment is live; D1 schema is 0001–0009 only. |
| Isolated Preview | Native Preview `harbour-table-demo` (ID `c2125407bcb34ffc87372dca4f1154bc`) on Worker `autonomous-sales-hq`; D1 `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`) | Preview exists; latest deployment #7 source `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a` is older than current PR #30 head. D1 schema is 0001–0010; Owner browser QA is pending. |
| Current candidate branch | PR #30 `integration/sales-hq-owner-review-candidate`; last fully CI-verified PR head before this documentation-only status refresh: `682a4fb3c2c4851f9158943f94dcb31f65e2075e` | Exact-head CI #1443 passed (80 files / 680 tests; zero npm audit vulnerabilities; type-check and Worker build passed). The follow-up is documentation-only and must pass its own CI. Candidate is not deployed to Preview or Production. Preview migration 0011 and a separate Preview deployment approval remain release gates. |

Production URL: https://autonomous-sales-hq.eastwala12.workers.dev/

## Workflows currently on main

### Deploy isolated Cloudflare Preview

`.github/workflows/preview-harbour-table.yml` exists on `main`, which is required for GitHub to expose the `workflow_dispatch` button. However, `main` contains the older three-attestation version for migrations 0002–0010 and does not check migration 0011. The candidate branch contains the revised four-attestation version and its job guard requires `refs/heads/integration/sales-hq-owner-review-candidate`. In the Actions **Branch** dropdown, select `integration/sales-hq-owner-review-candidate` to run that revised workflow. Selecting `main` would run the older version and is not acceptable for this SCOUT candidate. GitHub documents that `workflow_dispatch` requires the workflow file on the default branch, while the selected branch determines the run ref and SHA: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch.

The candidate workflow remains manual-only and Owner-gated. When dispatched with the candidate branch selected, the job requires the exact current open PR #30 head and all four attestations:

- `preview_ledger_reconciled=true`
- `preview_migration_0010_applied=true`
- `preview_migration_0011_applied=true`
- `preview_deploy_approved=true`

Before deployment, the revised workflow performs read-only D1 checks for the exact 0001–0011 ledger, tax evidence column, SCOUT adapter columns, the three SCOUT tables and four supporting indexes. It does **not** apply D1 migrations. The Owner must separately approve and apply Preview-only migration 0011, then independently verify the schema and exact Git blob checksum. Runbook: `docs/PREVIEW_MIGRATION_0011_SCOUT_OWNER_APPROVAL_RUNBOOK.md`.

**Credential prerequisite**

The workflow uses the GitHub repository Actions secret `CLOUDFLARE_API_TOKEN`. The previous owner-dispatched attempt reached Cloudflare but received HTTP 403 on the D1 Query API. Before querying D1, the candidate workflow now calls Cloudflare's read-only `/user/tokens/verify` endpoint and stops unless the token is active; it reports the token expiry (or `not set`) without printing the token value. This verifies token status only and does not change permissions. The read-only D1 preflight requires the account-level **D1 Read** permission for the Cloudflare account that owns the Preview database; Cloudflare lists D1 Read as an Account permission, not a per-database scope. The workflow uses HTTP POST to the D1 `/query` API for SELECT-only statements; D1 Write is not required for this preflight. For Worker Preview deployment and settings readback, use the legacy account-level **Workers Scripts Edit** permission or the replacement **Workers Editor** role at the Workers product scope. Do not add D1 Write solely for SELECT/PRAGMA preflight queries.

Update the secret only in GitHub repository → Settings → Secrets and variables → Actions. Never paste a token in chat, issues, logs or source code. A non-empty secret does not prove its permissions. Re-run the workflow only after the token has been reviewed and the owner explicitly approves the isolated Preview deployment.

**Owner dispatch sequence**

1. Open GitHub Actions → Deploy isolated Cloudflare Preview. In the Branch dropdown select `integration/sales-hq-owner-review-candidate` (not `main`) so the updated four-attestation workflow version runs.
2. Supply a release reference and the exact current 40-character PR #30 head SHA shown on the PR page.
3. Set `preview_ledger_reconciled=true` and `preview_migration_0010_applied=true` only after repeating the read-only checks that confirm Preview ledger 0001–0010 and all ten exact Git blob checksums. Those checks currently match; do not repeat any ledger or 0010 writes. Set `preview_migration_0011_applied=true` only after the separately approved 0011 DDL and exact checksum/schema verification. Set `preview_deploy_approved=true` only after a separate explicit approval for this isolated Preview deployment.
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

- Verify GitHub Settings → Branches and Rulesets directly. The connected integration returned no rulesets and 403 for the classic branch-protection endpoint, so the protection state is unverified; do not assume a required CI rule is active.
- Keep API tokens in GitHub Actions secrets only. Never commit, print, paste or expose them.
- Do not enable agents, unpause outbound, run customer messaging, process payments or create a live sale as part of deployment QA.
- This repository is separate from AFSANA; do not change AFSANA resources as part of Sales HQ work.
