# Preview D1 — migration 0010 owner-approval runbook

**Status:** PREPARED ONLY — NOT APPROVED, NOT EXECUTED  
**Date checked:** 16 December 2026  
**Applies only to:** the isolated Cloudflare D1 database named `autonomous-sales-hq-preview`  
**Preview D1 UUID:** `5498bec6-1d49-4ce7-89c5-f61761670ad2`  
**Never apply this runbook to production.**

## Purpose

Integrated PR #30 contains Worker code that reads and writes `proposals.tax_evidence_ref`. The named Preview D1 currently has application migrations `0001` through `0009`, and the `proposals.tax_evidence_ref` column is absent. The integrated Worker must not be deployed to this Preview schema until the owner explicitly approves this single Preview-only migration and its ledger checksum.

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

1. The owner has explicitly approved the exact operation: **apply migration 0010 to isolated Preview D1 UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`, record the verified checksum, and verify the result**.
2. The target name and UUID are independently read back in Cloudflare and match the Preview D1 above. Never infer a target from a saved dropdown or prior session.
3. The exact source migration file is re-read from the approved PR/merged commit and its Git blob SHA is verified.
4. A recovery point or documented disposable-Preview recovery plan is available.
5. Read-only preflight confirms:
   - `schema_migrations` exists;
   - `0010_proposal_tax_evidence` is absent;
   - `proposals.tax_evidence_ref` is absent;
   - application ledger currently includes the expected prior migration rows through `0009_owner_reviewed_proposals`.
6. Preview remains synthetic-only, owner-Access protected, with agents disabled, outbound paused and no Cron triggers.

If the column or ledger row already exists, stop and inspect the actual state. Do not repeat the ALTER. If the migration ledger is not at the expected state, stop and reconcile before writing.

## Controlled execution — only after explicit approval

Use Cloudflare D1 Studio against **Preview UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2` only**. Execute one statement per write; never bundle statements or target production.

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

- If Write 1 succeeds but Write 2 fails, stop. Do not repeat Write 1. Inspect the column and ledger, preserve evidence, then reconcile the single missing ledger row only after confirming the exact checksum and target database.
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
- Preview D1 ledger: migrations `0001`–`0009`; no `0010_proposal_tax_evidence` row.
- Preview `proposals.tax_evidence_ref`: absent.
- Production D1 ledger: migrations `0001`–`0009` with actual checksums; no migration 0010.
- Production `proposals.tax_evidence_ref`: absent.
- All read-only checks reported `rowsWritten=0`.

**Current decision: WAIT FOR THE OWNER'S EXPLICIT PREVIEW-ONLY MIGRATION APPROVAL.**
