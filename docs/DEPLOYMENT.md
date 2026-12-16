# Cloudflare deployment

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
3. Use **Run workflow** and select the `main` branch only.
4. Supply the required `release_reference` (approved PR or change reference).
5. Set `owner_approved` to true only after the owner has explicitly authorized this exact production release.
6. Set `production_schema_verified` to true only after checking that the live production D1 schema and application migration ledger match the Worker version being released. For a release with no schema changes, verify and record that no unapplied migration is required.
7. Confirm type-check, tests, build, dry run and deployment all pass.
8. Verify the production Worker URL, owner-only sign-in and relevant read-only health checks after deployment.

Deployment is manual by design. Routine pushes to `main` do not publish production. A dispatch from a feature branch is skipped. The job also skips unless the dispatch is from the repository owner GitHub account (`SyedHassanali24`), the original run actor and triggering actor are both that account, and both owner and production-schema attestations are true. This blocks another repository collaborator from dispatching or re-running the production release workflow. It also rejects a blank or overlong release reference.

The actor guard checks the GitHub login string, not the human's identity, device security or approval intent. Protect the owner GitHub account with strong authentication and keep repository Actions permissions restricted. The inputs remain explicit operator attestations, not automated D1 verification: the workflow does not query D1 or independently prove that the linked release reference is approved. The actual owner approval and D1 preflight must be completed before dispatch; the checkbox inputs do not replace those controls. Do not use this production workflow to create previews; previews require a separately named Worker and isolated D1 database.

## Database migration release procedure

This repository currently tracks applied schema files in the application table `schema_migrations`. Production D1 was inspected on 2026-12-16:
- Application migration rows `0001` through `0009` are present.
- The custom `schema_migrations.checksum` for migration `0009` matches that SQL file's Git blob SHA.
- Cloudflare CLI's separate `d1_migrations` bookkeeping table is **not present**.

**Important:** do not run a blanket `cf d1 migrations apply <DATABASE_ID> --dir database/migrations` against this existing production database until the two migration ledgers have been deliberately reconciled. Cloudflare's CLI uses its own `d1_migrations` table; because that table is currently absent, it would not know that this application already applied `0001`–`0009` and could attempt to replay them.

### Controlled release for proposal tax-evidence migration 0010

This sequence applies only when the matching PR has been reviewed and merged, and a production release is explicitly approved:

1. Confirm `main` contains `database/migrations/0010_proposal_tax_evidence.sql` and the Worker code that reads/writes `proposals.tax_evidence_ref`.
2. Confirm production still has `0001`–`0009` recorded and `proposals.tax_evidence_ref` is absent. Stop if either check differs.
3. Take/confirm an available D1 recovery point before writing.
4. In the **production** D1 Studio for database ID `dfbfb388-1e4a-454c-975f-9d66e3dc8428`, execute only the new migration's schema statement:
   `ALTER TABLE proposals ADD COLUMN tax_evidence_ref TEXT NOT NULL DEFAULT '';`
5. In a separate write, record the migration in the repository's existing application ledger, using the Git blob SHA of the exact merged migration file:
   `INSERT INTO schema_migrations(migration_id, checksum) VALUES ('0010_proposal_tax_evidence', '<verified Git blob SHA>');`
   Do not copy a checksum from a different branch/file revision.
6. Verify independently with `PRAGMA table_info(proposals)` and `SELECT migration_id, checksum FROM schema_migrations WHERE migration_id='0010_proposal_tax_evidence'`. Confirm one column and one matching ledger row.
7. Only after the schema check passes, manually run **Deploy to Cloudflare** with `main` selected. Verify CI/build/dry-run/deploy, Worker health and owner-only Access.
8. Verify proposal-read APIs and the owner-only approval rejection path against the deployed Worker. Do not create real proposal or customer records for smoke testing.

If step 4 succeeds but step 5 fails, stop and reconcile the schema and ledger before retrying. Do not re-run the `ALTER TABLE` statement; it is not idempotent. If a write or deployment result is uncertain, inspect the live schema and ledger before taking any further action.

This procedure is specific to migration 0010. Future migrations require a new reviewed sequence. No production migration or deployment is authorized by this document.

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


## Integrated PR #30 — isolated Preview schema prerequisite

The integrated candidate includes migration 0010_proposal_tax_evidence.sql and Worker code that reads/writes proposals.tax_evidence_ref. Read-only Preview checks on 16 December 2026 found the expected schema objects sampled for migrations 0003–0009, but the ledger is incomplete: 0002_migration_tracking is missing, 0003–0009 rows contain the literal pending checksum placeholder, and proposals.tax_evidence_ref is absent. Production has the 0002 row and verified hashes for 0003–0009. All reads wrote zero rows.

Before integrated Preview deployment, obtain explicit owner approval for the Preview-only ledger reconciliation (insert the missing 0002 row and replace pending hashes for 0003–0009), verify those eight rows independently, then obtain separate approval for migration 0010's one-column ALTER and exact ledger entry. Before any write to Preview D1, re-read the exact merged migration file and verify its Git blob SHA immediately before execution; if the file hash changes, stop and recalculate the approved procedure. A separate manual-only Preview workflow is prepared; it requires owner dispatch on main plus three attestations: preview_ledger_reconciled, preview_migration_0010_applied, preview_deploy_approved. It does not run database migrations. Do not deploy the integrated Worker to the old schema or mutate production D1.
