# Preview D1 — migration 0011 SCOUT owner-approval runbook

**Status — COMPLETED for isolated Preview D1 only; live read-only re-verified 30 December 2026. DO NOT EXECUTE THIS RUNBOOK AGAIN.** Preview D1 5498bec6-1d49-4ce7-89c5-f61761670ad2 contains migrations 0001–0011, including migration 0011 checksum aa4a0def8bf5429b94327e02a11f07ac54cb2b7e. The two source_registry adapter columns, all three SCOUT tables and all four named indexes are present. The current live source row remains manual-only: automation_allowed=0, adapter_id=NULL and adapter_enabled=0. The three SCOUT tables currently contain zero rows; all latest verification queries were read-only and reported rows_written=0 and changed_db=false. Both global pauses remain true, all agents paused/disabled and no tasks queued/running. Production D1 was not migrated; migrations 0010 and 0011 remain absent there. This file is retained as a historical audit record only. As of 1 January 2027, PR #30 exact head is `5d5c0fb5387e9499b18641c053d8365a6167b478`; exact-head CI [#52928415392](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/52928415392) passed (84/84 files, 715/715 tests, zero high/critical dependency vulnerabilities, Worker type-check and build passed). This current PR candidate is not deployed to Preview. Do not replay any DDL or ledger INSERT from the archived procedure below.

Applies only to isolated Preview D1:
- Name: `autonomous-sales-hq-preview`
- UUID: `5498bec6-1d49-4ce7-89c5-f61761670ad2`
- Migration: `database/migrations/0011_scout_overpass_adapter.sql`
- Current PR #30 candidate Git blob SHA: `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e`

Never apply this runbook to Production. This runbook is not an approval. A future database write requires a separate explicit Owner approval for this exact Preview D1 and migration.

## Why migration 0011 was required (historical context)

The current PR #30 Worker reads and writes the following migration 0011 objects:
- `source_registry.adapter_id` and `source_registry.adapter_enabled`;
- `scout_adapter_runs` run-history table;
- `scout_candidates` unverified research candidate table;
- `scout_source_daily_usage` quota counter table;
- four supporting indexes.

The live Preview now has migration 0011 applied and verified. The last recorded Cloudflare read-back shows Preview deployment #11 runs source aa5721d64a281b3ac19bd461c5965cad12c80c8d, not the current PR #30 head 5d5c0fb5387e9499b18641c053d8365a6167b478. Re-verify the live deployment identity before any future Preview QA; this historical runbook is not a live status check. This runbook therefore remains relevant only as a historical record of the database migration; it is not evidence that the current PR #30 Worker candidate has been deployed.

## Historical preconditions (satisfied before the prior Preview-only migration; do not repeat)

The following was the required approval and preflight checklist before the earlier Preview-only write. It is retained for audit; migration 0011 is already present, so do not perform these steps again:
1. Applying migration 0011 to Preview D1 UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2` only.
2. Any required recovery/recreation plan for this isolated test database.
3. A fresh read-only preflight showing the target database name and UUID, the current schema ledger 0001–0010, both new source_registry columns absent, the three SCOUT tables absent, and the four indexes absent.

Also re-fetch the migration file from the exact Owner-approved source commit immediately before execution and confirm its Git blob SHA is exactly `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e`. If the blob differs, stop and regenerate this runbook against the exact approved artifact. If any schema object or ledger row already exists, stop and inspect; do not blindly replay ALTER or CREATE statements.

Historical pre-migration snapshot from 24 December 2026 confirmed

## Reviewed migration content

The approved migration artifact adds:
- nullable TEXT `source_registry.adapter_id`;
- INTEGER `source_registry.adapter_enabled NOT NULL DEFAULT 0 CHECK (adapter_enabled IN (0,1))`;
- `scout_adapter_runs` with request status, HTTP status, byte count, candidate/rejection counts and safe error code;
- `scout_candidates` with provider identifiers, listing attributes, provenance, first/last seen timestamps, Owner review status and optional CRM-import reference;
- `scout_source_daily_usage` with a request counter constrained to 0–10 per source/day;
- indexes `idx_source_registry_adapter`, `idx_scout_adapter_runs_quota`, `idx_scout_candidates_review`, and `idx_scout_candidates_business`.

The migration file contains a placeholder ledger insert using the literal `pending`. **Do not copy that placeholder into Preview’s ledger.** After the DDL is independently verified, record the exact file Git blob SHA shown above.

## Historical controlled execution procedure — completed; do not replay

The following execution sequence records the procedure used for the earlier separately approved Preview-only write. It is archived for audit only. Do not run it again: migration 0011 is already recorded and its schema is present. Do not use Cloudflare D1 Studio to replay any statement below.

1. Add the two source registry columns using the exact clauses from the migration:
```sql
ALTER TABLE source_registry ADD COLUMN adapter_id TEXT;
ALTER TABLE source_registry ADD COLUMN adapter_enabled INTEGER NOT NULL DEFAULT 0
  CHECK (adapter_enabled IN (0,1));
```

2. Create all three tables exactly as defined in `database/migrations/0011_scout_overpass_adapter.sql`, preserving every CHECK, UNIQUE, DEFAULT and FOREIGN KEY clause:
   - `scout_adapter_runs`;
   - `scout_candidates`;
   - `scout_source_daily_usage`.

   Re-fetch the exact migration file before execution; do not reconstruct or simplify the DDL from this summary. The tables must exist before their dependent indexes are created.

3. After the three tables exist, create all four indexes exactly as defined in the same migration file:
   - `idx_source_registry_adapter` on `source_registry`;
   - `idx_scout_adapter_runs_quota` on `scout_adapter_runs`;
   - `idx_scout_candidates_review` on `scout_candidates`;
   - `idx_scout_candidates_business` on `scout_candidates`.

   Do not attempt to create an index before its target table exists.

4. Perform read-only schema checks. Confirm:
   - `adapter_id`: TEXT, nullable, no default;
   - `adapter_enabled`: INTEGER, not-null, default 0;
   - all three SCOUT tables match all 42 expected column definitions, including ordinal position, type, NOT NULL, default and primary-key position;
   - all six foreign keys match their source/target columns and update/delete/match rules;
   - all four named indexes have the expected table, uniqueness/partial flags and exact key-column order, collation and ASC/DESC direction;
   - all six migration CHECK constraints are present, and the candidate table retains its UNIQUE(source_id,provider_id) constraint;
   - no unrelated table/column was changed.

The current Preview workflow repeats these checks with SELECT/PRAGMA-only D1 queries before deploy. It requires zero rows written for every preflight query and does not execute migration SQL. A passing code-level CI or local SQLite fixture is not evidence that the live Preview database has been migrated.

5. Only after DDL is independently confirmed, insert the exact migration ledger row:
```sql
INSERT INTO schema_migrations(migration_id, checksum)
VALUES ('0011_scout_overpass_adapter', 'aa4a0def8bf5429b94327e02a11f07ac54cb2b7e');
```

6. Re-read the entire ledger and require migrations 0001–0011 to appear exactly once with checksums matching the approved artifacts. Independently query `pragma_table_info('source_registry')`, the three table names and four index names. All read-only checks must report `rows_written=0`.
If a statement fails or its result is uncertain, stop and inspect the live schema before proceeding. Never repeat an ALTER TABLE statement on an uncertain result. Do not set the deployment attestation until the exact ledger and schema checks have been independently verified.

## Remaining Preview code-deployment gate

Migration 0011 is complete; this is now only a separate code-deployment gate. The candidate-branch integrated Preview workflow still requires four explicit booleans, all defaulting to false. The migration booleans are read-only attestations and must match the live schema; they do not run SQL:
- `preview_ledger_reconciled`
- `preview_migration_0010_applied`
- `preview_migration_0011_applied`
- `preview_deploy_approved`

GitHub requires this workflow path to exist on the default branch for the Actions `workflow_dispatch` button to appear; it does exist on `main`. For this revised four-gate workflow, select branch `integration/sales-hq-owner-review-candidate` in the Actions Branch dropdown because the candidate version's job guard requires that exact ref. Selecting `main` runs the older three-attestation workflow and does not verify migration 0011. The run still requires the Owner account, exact current PR #30 head, truthful schema attestations and separate Preview deployment approval. See https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch.

Do not merge PR #30 or dispatch the workflow as part of this runbook. Browser/mobile/accessibility QA, owner sign-in and non-owner denial remain independent release checks.

## Safety and release boundaries

Migration 0011 only establishes bounded research storage. It does not authorize source approval, activate SCOUT, run a provider query, create CRM prospects, create contacts or contact permissions, send a message, create proposals, collect payment, or record a sale. Keep global and outbound pauses enabled. Production D1 and Production Worker must remain unchanged.
