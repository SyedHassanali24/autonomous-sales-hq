# Preview D1 — migration 0011 SCOUT owner-approval runbook

**Status — prepared only, live read-only preflight repeated 24 December 2026. NOT approved, NOT executed, NOT applied to Preview.** Cloudflare confirmed Preview D1 name `autonomous-sales-hq-preview` and UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`. The exact ledger contains migrations 0001–0010 with checksums matching the candidate migration artifacts; 0011 is absent. Both target `source_registry` columns, all three SCOUT tables and all four named indexes are absent. Every live preflight SELECT/PRAGMA reported `rows_written=0`.

Applies only to isolated Preview D1:
- Name: `autonomous-sales-hq-preview`
- UUID: `5498bec6-1d49-4ce7-89c5-f61761670ad2`
- Migration: `database/migrations/0011_scout_overpass_adapter.sql`
- Current PR #30 candidate Git blob SHA: `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e`

Never apply this runbook to Production. This runbook is not an approval. A future database write requires a separate explicit Owner approval for this exact Preview D1 and migration.

## Why migration 0011 is required

The current PR #30 Worker reads and writes the following migration 0011 objects:
- `source_registry.adapter_id` and `source_registry.adapter_enabled`;
- `scout_adapter_runs` run-history table;
- `scout_candidates` unverified research candidate table;
- `scout_source_daily_usage` quota counter table;
- four supporting indexes.

Preview’s earlier verified migration record stopped at 0010. Successful Preview deployment #12 used older source commit `0371d6a0dc8094ec3f6fe4dea95b1557c28e372a` and did not deploy this current candidate. Do not infer migration 0011 is present from the older deployment or an application health check.

## Mandatory preconditions

Before any write, obtain separate and explicit Owner approvals for:
1. Applying migration 0011 to Preview D1 UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2` only.
2. Any required recovery/recreation plan for this isolated test database.
3. A fresh read-only preflight showing the target database name and UUID, the current schema ledger 0001–0010, both new source_registry columns absent, the three SCOUT tables absent, and the four indexes absent.

Also re-fetch the migration file from the exact Owner-approved source commit immediately before execution and confirm its Git blob SHA is exactly `aa4a0def8bf5429b94327e02a11f07ac54cb2b7e`. If the blob differs, stop and regenerate this runbook against the exact approved artifact. If any schema object or ledger row already exists, stop and inspect; do not blindly replay ALTER or CREATE statements.

Fresh live read-only verification repeated on 24 December 2026 confirms Preview migrations 0001–0010 are present exactly once and all ten stored checksums match their current candidate migration artifacts. The preflight returned 10 ledger rows; `source_registry` has 15 columns and neither SCOUT adapter column; none of the three target tables or four target indexes exists. The existing 0002–0009 ledger reconciliation and migration 0010 were completed previously. Do not repeat or alter those rows, do not replay migration 0010, and do not include them in this operation. Repeat this read-only ledger/schema preflight immediately before any migration 0011 write; if any row or checksum differs, stop and investigate rather than silently reconciling it.

## Reviewed migration content

The approved migration artifact adds:
- nullable TEXT `source_registry.adapter_id`;
- INTEGER `source_registry.adapter_enabled NOT NULL DEFAULT 0 CHECK (adapter_enabled IN (0,1))`;
- `scout_adapter_runs` with request status, HTTP status, byte count, candidate/rejection counts and safe error code;
- `scout_candidates` with provider identifiers, listing attributes, provenance, first/last seen timestamps, Owner review status and optional CRM-import reference;
- `scout_source_daily_usage` with a request counter constrained to 0–10 per source/day;
- indexes `idx_source_registry_adapter`, `idx_scout_adapter_runs_quota`, `idx_scout_candidates_review`, and `idx_scout_candidates_business`.

The migration file contains a placeholder ledger insert using the literal `pending`. **Do not copy that placeholder into Preview’s ledger.** After the DDL is independently verified, record the exact file Git blob SHA shown above.

## Controlled execution

Only after the separate Preview-only Owner approval and successful preflight, use Cloudflare D1 Studio against the Preview UUID above. Never use Production D1. Execute one reviewed statement at a time. Do not use a broad migration command or run this file blindly because its bundled ledger insert contains `pending`.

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

## Deployment workflow gate

The candidate-branch integrated Preview workflow requires four explicit booleans, all defaulting to false:
- `preview_ledger_reconciled`
- `preview_migration_0010_applied`
- `preview_migration_0011_applied`
- `preview_deploy_approved`

GitHub requires this workflow path to exist on the default branch for the Actions `workflow_dispatch` button to appear; it does exist on `main`. For this revised four-gate workflow, select branch `integration/sales-hq-owner-review-candidate` in the Actions Branch dropdown because the candidate version's job guard requires that exact ref. Selecting `main` runs the older three-attestation workflow and does not verify migration 0011. The run still requires the Owner account, exact current PR #30 head, truthful schema attestations and separate Preview deployment approval. See https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch.

Do not merge PR #30 or dispatch the workflow as part of this runbook. Browser/mobile/accessibility QA, owner sign-in and non-owner denial remain independent release checks.

## Safety and release boundaries

Migration 0011 only establishes bounded research storage. It does not authorize source approval, activate SCOUT, run a provider query, create CRM prospects, create contacts or contact permissions, send a message, create proposals, collect payment, or record a sale. Keep global and outbound pauses enabled. Production D1 and Production Worker must remain unchanged.
