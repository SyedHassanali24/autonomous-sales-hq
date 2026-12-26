
# Production D1 — migration 0010 and 0011 Owner approval runbook

**Status — prepared only, 22 December 2026. NOT approved, NOT executed, NOT verified on Production.**

This is a controlled plan for Production D1 only. It does not authorise any write or release.

- Production D1 name: autonomous-sales-hq
- Production D1 UUID: dfbfb388-1e4a-454c-975f-9d66e3dc8428
- Migration 0010: database/migrations/0010_proposal_tax_evidence.sql
- Migration 0010 Git blob SHA: 6c66ece7007e3283ccb6b5cadc6769c74d69cc67
- Migration 0011: database/migrations/0011_scout_overpass_adapter.sql
- Migration 0011 Git blob SHA: aa4a0def8bf5429b94327e02a11f07ac54cb2b7e

## Verified starting boundary

The latest recorded read-only Production D1 state is migrations 0001–0009. Migration 0010 and proposals.tax_evidence_ref are absent. Migration 0011 and its SCOUT adapter columns, tables and indexes are absent. No Production D1 mutation is included in this work.

Production must remain unchanged until the Owner separately approves each schema step. Preview approval, migration evidence or a green CI run never authorises Production D1 writes.

## Independent code-review gate

The manual Production workflow also requires at least one **latest submitted APPROVED review from a human reviewer other than the PR author, attached to the exact PR head SHA**. The workflow reads all paginated PR reviews, ignores pending drafts, chooses each reviewer's latest submitted state, and fails closed if no independent latest approval remains. A previous approval does not count if that reviewer later submits a newer `CHANGES_REQUESTED`, `COMMENTED` or `DISMISSED` review. In addition, any reviewer's latest submitted `CHANGES_REQUESTED` state blocks release, even when a different reviewer has approved. Bot approvals and the PR author's own approval are never sufficient.

The PR's reviewed head SHA and its merge commit SHA are different Git references in a normal merge-commit workflow. The release gate therefore checks them separately: the selected PR's `merge_commit_sha` must equal the approved Production source commit on `main`, while the review's `commit_id` must equal the PR's `head.sha`. Do not compare a review commit directly to the resulting merge commit.

This is an additional code-review requirement; it does not replace the separate Owner approvals below for Production D1 migrations, recovery planning, schema verification or the Production Worker release. A green CI run, a merged PR or the manual Owner attestation does not replace an independent review.

## Required separate approvals

Before any operation, the Owner must provide distinct, explicit approvals for:
1. Applying migration 0010 to the exact Production D1 UUID above.
2. Applying migration 0011 to the same exact Production D1 UUID above.
3. A suitable recovery point or documented recovery plan.
4. The Production Worker release itself, after code review/merge and independent schema verification.

Do not infer any of these approvals from a generic continue, a CI pass, a Preview test or a prior approval for a different database.

## Artifact verification

Immediately before each migration, re-fetch the exact migration file from the reviewed, merged source commit and compare its Git blob SHA with the values above. If either file changed, stop and update this runbook/checksum record before considering a write.

Do not use a blanket wrangler d1 migrations apply or cf d1 migrations apply command against this existing database. The application schema_migrations ledger and Cloudflare CLI bookkeeping are distinct; blindly applying all historic files can replay changes already present.

## Controlled sequence

Only after the separate Owner approvals and a fresh read-only preflight:

1. Confirm the target database name and UUID from Cloudflare. Read the complete schema_migrations ledger and relevant pragma_table_info / index metadata. Stop if the actual state differs from the documented starting point.
2. Apply only the reviewed migration 0010 change from its exact artifact. It adds proposals.tax_evidence_ref as a non-null TEXT column with an empty-string default.
3. Independently read back the column shape. Only then record migration row 0010_proposal_tax_evidence with exact checksum 6c66ece7007e3283ccb6b5cadc6769c74d69cc67. Re-read the row and column; do not repeat an uncertain ALTER.
4. Obtain the separate Owner approval for migration 0011. Re-fetch and verify the exact migration artifact. Apply only its reviewed DDL: source_registry.adapter_id, source_registry.adapter_enabled, three SCOUT tables and four named indexes. Do not copy the source migration's placeholder ledger checksum pending.
5. Independently verify all 42 SCOUT column definitions (ordinal position, type, nullability, default and primary-key position), six foreign keys, the four named indexes (table, uniqueness/partial flags, exact nine key columns/order/collation/direction), all six CHECK constraints, UNIQUE(source_id,provider_id), both source_registry columns and exact row 0011_scout_overpass_adapter with checksum aa4a0def8bf5429b94327e02a11f07ac54cb2b7e. Use SELECT/PRAGMA-only checks and require zero rows written.
6. Re-read the complete Production ledger and require migrations 0001–0011 exactly once, with each checksum matching the approved migration artifacts. All verification queries must be SELECT/PRAGMA only and report zero rows written.
7. Keep the Production release attestations false until the Owner has independently checked all evidence. The candidate deployment workflow additionally requires separate production_migration_0010_applied=true, production_migration_0011_applied=true, production_schema_verified=true and owner_approved=true. It deploys no D1 migrations.
8. Only after PR review/merge, an exact merged commit and a separate Production release approval may the Owner consider dispatching the manual Production workflow from main.

If any statement fails or its outcome is uncertain, stop and inspect live metadata before proceeding. Never repeat DDL based on an uncertain response.

## What migration 0011 does not authorise

Migration 0011 creates bounded SCOUT research storage and quota metadata. It does not approve a provider source, enable an agent, remove global pauses, run prospect research, create contact permissions, send messages, create proposals, process payments or claim a sale.

**Production remains blocked:** current Production ledger is 0001–0009. No migration, deployment, agent activation or customer outreach was performed by creating this runbook or adding the workflow guard.
