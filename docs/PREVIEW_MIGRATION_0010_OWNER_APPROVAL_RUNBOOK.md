# Preview D1 — migration 0010 owner-approval runbook

> **Current status — verified 17 December 2026: COMPLETED AND VERIFIED for isolated Preview only.** The Preview ledger contains migrations `0001`–`0010`; all ten stored checksums match the current migration-file Git blob SHAs. The `proposals.tax_evidence_ref` column exists as `TEXT NOT NULL DEFAULT ''`. Fresh verification queries were read-only and reported zero rows written. Production D1 was not changed.

> **Do not execute the historical SQL below again.** In particular, do not repeat the 0002 ledger insert, 0003–0009 checksum updates, 0010 ALTER, or 0010 ledger insert. The SQL and approval checklist are retained for audit/history only. The current integrated PR #30 Worker is still **not deployed** to Preview; its manual owner-gated workflow is absent from `main`. This completed migration record does not authorize PR merge, Production deployment, agent activation, or customer contact.


**Historical status (16 December 2026; superseded by the current verified status above):** PREPARED ONLY — NOT APPROVED, NOT EXECUTED  
**Date checked:** 16 December 2026  
**Applies only to:** the isolated Cloudflare D1 database named `autonomous-sales-hq-preview`  
**Preview D1 UUID:** `5498bec6-1d49-4ce7-89c5-f61761670ad2`  
**Never apply this runbook to production.**

## Purpose

Integrated PR #30 contains Worker code that reads and writes `proposals.tax_evidence_ref`. The named Preview D1 has the expected schema objects sampled for migrations `0003` through `0009`, but its application ledger is not clean: `0001` has a real checksum, the expected `0002_migration_tracking` row is absent, and `0003`–`0009` rows still contain the literal `pending` placeholder. The production ledger confirms that a separate `0002` row with the migration file's actual SHA is part of the recorded migration history. The `proposals.tax_evidence_ref` column is absent. The integrated Worker must not be deployed until the prior ledger checksums are reconciled under explicit approval and migration 0010 is applied and verified under a separate explicit Preview-only approval.

This document is a prepared procedure. It does not grant its own authorization and must not be interpreted as approval to perform a database write or deploy a Worker.

## Exact migration artifact

Current PR #30 candidate head at preparation time:
`602bd5c0aea60027c62150e3bcdad2e0cdd86728`

Migration path:
`database/migrations/0010_proposal_tax_evidence.sql`

Verified Git blob SHA:
`6c66ece7007e3283ccb6b5cadc6769c74d69cc67`

Expected schema change:
- Add exactly one non-null TEXT column named `tax_evidence_ref` to `proposals`.
- Default value: empty string.
- Add exactly one application migration-ledger row `0010_proposal_tax_evidence` with the exact Git blob SHA above.

**Important:** the source migration file has an `INSERT OR IGNORE` containing the literal checksum `pending`. Do not execute the full migration file or copy that placeholder into the ledger. Use the one ALTER statement below and a separate ledger INSERT with the verified Git blob SHA. Re-check the exact migration blob SHA against the currently approved/merged file immediately before any write; if it differs, stop and recalculate.

## Mandatory approvals and preconditions

Do not begin until all are true:

1. The owner has explicitly approved the **Preview-only ledger reconciliation** for UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`: insert the missing 0002 row and replace the seven 0003–0009 `pending` hashes with the verified Git blob SHAs.
2. The target name and UUID are independently read back in Cloudflare and match the Preview D1 above. Never infer a target from a saved dropdown or prior session.
3. The exact source migration file is re-read from the approved PR/merged commit and its Git blob SHA is verified.
4. A recovery point or documented disposable-Preview recovery plan is available.
5. Read-only preflight confirms:
   - `schema_migrations` exists;
   - `0001_initial` has the verified bootstrap checksum;
   - `0002_migration_tracking` is absent from Preview, although it exists in the production ledger;
   - `0003`–`0009` rows exist and each checksum is exactly `pending`;
   - `0010_proposal_tax_evidence` is absent;
   - `proposals.tax_evidence_ref` is absent;
   - expected schema objects/columns from 0003–0009 have been sampled read-only and are present.
6. After the ledger has been reconciled and independently verified, the owner has separately and explicitly approved **migration 0010**: add the one `tax_evidence_ref` column and record the exact 0010 Git blob SHA. Approval for ledger reconciliation does not authorize this schema change; approval for migration 0010 does not authorize reconciliation of prior rows.
7. Preview remains synthetic-only, owner-Access protected, with agents disabled, outbound paused and no Cron triggers.

If the column or ledger row already exists, stop and inspect the actual state. Do not repeat the ALTER. If the migration ledger is not at the expected state, stop and reconcile before writing.

## Checksum reconciliation — separate owner approval required

Read-only preflight on 16 December 2026 found these Preview ledger discrepancies:

| Migration | Current Preview ledger state | Current Git blob SHA |
|---|---|---|
| 0002_migration_tracking | missing row | `16f353671f99ab297f7e5408ec08f127ed675b1f` |
| 0003_access_membership | `pending` | `c63c865268d7323d3e9feb2a82775f43e714fd2a` |
| 0004_source_registry | `pending` | `f23b6cdaff7c2ec3da1752f2908a521ffb7326c1` |
| 0005_sale_verification_and_packages | `pending` | `30407ebe0d0bbbdd6a9df8cae5fd4cfe894d63c8` |
| 0006_scheduler_leases_and_retries | `pending` | `1fa5fc3dd1b62c0a199471df89172dc6537974a7` |
| 0007_manual_csv_import_provenance | `pending` | `e090db74e54715653d9caead0debb3eb815ab296` |
| 0008_discovery_records | `pending` | `dd1793fb9adb16d364cf28aa397d61a4f78d9d1d` |
| 0009_owner_reviewed_proposals | `pending` | `22fce502e012518d87a1954ecf12b08e54a28bad` |

The schema samples found the corresponding `members`, `source_registry`, `sources`, `contact_permissions`, `service_packages`, task lease/retry columns, `lead_import_batches`, `discovery_records`, owner-reviewed `proposals`, and acceptance/payment fields in `deals`. This is a schema-shape check, not proof that the ledger is complete or that placeholder checksums are trustworthy. The production ledger contains the 0002 row and the same verified 0003–0009 Git blob hashes listed above.

Before migration 0010, obtain explicit owner approval for reconciling all eight rows. If approved, re-fetch the seven migration files and re-check their exact Git blob SHAs immediately before writing. Then perform seven separate conditional updates, each in this form (substitute the exact migration ID and SHA from the table):

```sql
UPDATE schema_migrations
SET checksum = '<verified_git_blob_sha>'
WHERE migration_id = '<exact_migration_id>'
  AND checksum = 'pending';
```

After the seven updates, independently SELECT each row and require exactly one matching ID/SHA. If any update changes zero rows or returns an unexpected result, stop and inspect; do not overwrite a non-pending checksum. For `0002_migration_tracking`, insert the missing row only after confirming it is still absent:

```sql
INSERT INTO schema_migrations(migration_id, checksum)
SELECT '0002_migration_tracking', '16f353671f99ab297f7e5408ec08f127ed675b1f'
WHERE NOT EXISTS (
  SELECT 1 FROM schema_migrations WHERE migration_id = '0002_migration_tracking'
);
```

Then independently SELECT the row and compare it with the production ledger and the current Git blob SHA. Do not overwrite any existing non-matching row silently.

This reconciliation is a database write separate from adding migration 0010. It is not covered by approval for the 0010 column alone.

## Controlled execution — only after explicit approval

Use Cloudflare D1 Studio against **Preview UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2` only**. Execute one statement per write; never bundle statements or target production. Proceed only after the approved 0002 + 0003–0009 ledger reconciliation has been independently verified and the separate migration 0010 approval is recorded.

### Write 1 — add the one column

```sql
ALTER TABLE proposals ADD COLUMN tax_evidence_ref TEXT NOT NULL DEFAULT '';
```

Expected result: one successful schema alteration. If the outcome is uncertain, do not retry. Read the schema first.

### Read-only check between writes

```sql
SELECT name, type, "notnull" AS not_null, dflt_value AS default_value
FROM pragma_table_info('proposals')
WHERE name = 'tax_evidence_ref';
```

Expected: exactly one row; type `TEXT`, not-null flag `1`, default `''`.

### Write 2 — record the application migration

Only after Write 1 is independently confirmed, and only if the exact SHA still matches:

```sql
INSERT INTO schema_migrations(migration_id, checksum)
VALUES ('0010_proposal_tax_evidence', '6c66ece7007e3283ccb6b5cadc6769c74d69cc67');
```

Expected: exactly one new ledger row. Do not use `INSERT OR IGNORE`, do not store `pending`, and do not run the entire migrations directory.

### Final read-only verification

```sql
SELECT migration_id, checksum
FROM schema_migrations
WHERE migration_id = '0010_proposal_tax_evidence';
```

Expected: exactly one row with the exact verified Git blob SHA.

Also re-read:
```sql
SELECT name, type, "notnull" AS not_null, dflt_value AS default_value
FROM pragma_table_info('proposals')
WHERE name = 'tax_evidence_ref';
```

Expected: exactly one correctly defined column. Record the timestamp, Preview UUID, source commit, migration blob SHA, both write outcomes and verification reads in the QA record.

## Failure handling

- If the 0002 insert succeeds but a subsequent 0003–0009 checksum update fails, stop; inspect every row read-only and reconcile only with explicit owner approval. Do not repeat a successful insert blindly.
- If the 0010 column ALTER succeeds but its ledger INSERT fails, stop. Do not repeat the ALTER. Inspect the column and ledger read-only, preserve evidence, then reconcile only the one missing 0010 ledger row after confirming the exact SHA and target database.
- If any response is uncertain, use read-only inspection before any retry.
- If the ledger row exists with a different checksum, stop. Do not overwrite it silently.
- If any command targets production UUID `dfbfb388-1e4a-454c-975f-9d66e3dc8428`, cancel and do not execute it.
- Never run a blanket `cf d1 migrations apply` for this existing application ledger.

## What this approval does not authorize

A Preview migration approval does **not** authorize:
- any production D1 write or migration;
- PR merge or production deployment;
- integrated Preview deployment by itself;
- agent activation, Cron activation, outbound messaging or external integrations;
- CRM, prospect, permission, proposal, deal or payment writes.

After a successful Preview schema migration, obtain a separate go-ahead for integrated Preview deployment and interactive QA. Manual owner/non-owner login, responsive, keyboard, zoom, screen-reader, network and regression checks still need real browser evidence.

## Current recorded preflight

As of 16 December 2026, fresh read-only verification showed:
- Preview D1 ledger: `0001_initial` has its bootstrap checksum; `0002_migration_tracking` row is missing; `0003`–`0009` rows have literal `pending` checksums; no `0010_proposal_tax_evidence` row.
- Preview schema samples for migrations 0003–0009 are present, but `proposals.tax_evidence_ref` is absent.
- Production D1 ledger: migrations `0001`–`0009` with actual checksums; no migration 0010.
- Production `proposals.tax_evidence_ref`: absent.
- All read-only checks reported `rowsWritten=0`.

**Current decision: WAIT FOR EXPLICIT OWNER APPROVAL TO RECONCILE THE MISSING PREVIEW 0002 ROW AND PENDING CHECKSUMS 0003–0009, THEN SEPARATE EXPLICIT APPROVAL FOR PREVIEW MIGRATION 0010.**


## Read-only migration artifact revalidation — 16 December 2026

The migration files on integrated candidate commit `12c400d3d116dd90ddebcc7f9d3e3b56462a3156` were re-read from GitHub and their current Git blob SHAs compared with the values above. All nine references match:

| Migration | Revalidated Git blob SHA | Result |
|---|---|---|
| 0002_migration_tracking | `16f353671f99ab297f7e5408ec08f127ed675b1f` | Match |
| 0003_access_membership | `c63c865268d7323d3e9feb2a82775f43e714fd2a` | Match |
| 0004_source_registry | `f23b6cdaff7c2ec3da1752f2908a521ffb7326c1` | Match |
| 0005_sale_verification_and_packages | `30407ebe0d0bbbdd6a9df8cae5fd4cfe894d63c8` | Match |
| 0006_scheduler_leases_and_retries | `1fa5fc3dd1b62c0a199471df89172dc6537974a7` | Match |
| 0007_manual_csv_import_provenance | `e090db74e54715653d9caead0debb3eb815ab296` | Match |
| 0008_discovery_records | `dd1793fb9adb16d364cf28aa397d61a4f78d9d1d` | Match |
| 0009_owner_reviewed_proposals | `22fce502e012518d87a1954ecf12b08e54a28bad` | Match |
| 0010_proposal_tax_evidence | `6c66ece7007e3283ccb6b5cadc6769c74d69cc67` | Match |

This check validates repository artifacts only. It did not connect to Cloudflare D1, inspect or change the live Preview ledger, run SQL, deploy a Worker, or authorize either database approval step. Re-fetch and compare the exact migration blobs again immediately before any separately approved Preview write.


## Execution status update — 17 December 2026 (supersedes the 16 December preflight)

The dated 16 December preflight and decision above are historical snapshots; they are no longer the current database state.

The owner-approved Preview-only ledger reconciliation and migration 0010 were subsequently completed and independently verified:

- Target: Preview D1 `autonomous-sales-hq-preview`, UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`.
- Ledger: migrations `0001`–`0010` are present with verified Git blob checksums.
- Schema: `proposals.tax_evidence_ref` exists as `TEXT NOT NULL DEFAULT ''`.
- Migration row: `0010_proposal_tax_evidence`.
- Exact migration Git blob SHA: `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`.
- Production D1 was not written or migrated.

**Do not execute the SQL writes in the historical procedure again.** In particular, do not repeat the 0002 insert, 0003–0009 checksum updates, 0010 ALTER or 0010 ledger insert. For any later inspection, use read-only schema and ledger queries first. If current state differs from this record, stop and reconcile the evidence before proposing any write.

This completion does not mean the integrated PR #30 Worker has been deployed. Its manual owner-gated Preview workflow is still absent from `main`; integrated Preview deployment and interactive browser QA remain pending. It does not authorize Production migration/deployment, PR merge, agent activation, Cron activation, outbound messaging, CRM mutation or customer contact.
