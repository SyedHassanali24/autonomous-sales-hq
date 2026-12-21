# Cloudflare deployment

> **Current repository safety status — read-only verified 21 December 2026:** PR #30 integrated application candidate is at `da7929455dac42e846cf7569bf5dd26586e83a92`. Exact-head CI [#50748610328](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50748610328) passed **71/71 test files and 492/492 tests**, TypeScript/Worker type-check, Worker build, and locked dependency audit with **0 high/critical vulnerabilities**. The latest regression covers concurrent Owner **approve-vs-reject** decisions for the same ORBIT handoff, asserting one terminal approval state and a child task only when approval wins. Existing coverage also verifies duplicate proposal and concurrent double-approval idempotency, owner-only decisions, succeeded-parent dependency, target dry-run gating and no customer side effects. The candidate includes Owner/Admin Compliance suppression UI, Owner-only audited suppression add/remove controls, exact-channel manual and scheduled ECHO draft suppression, indexed per-candidate checks, deterministic PULSE/CLOSER latest-discovery tie-breaking, and bounded internal role handlers. PR #30 remains open, Draft and unmerged.
>
> **Production-safety PR #33:** branch `safety/current-main-production-manual-only-2026-12-19`, exact head `592c228f3e99a1e48b98f190d7d443968d55f481`, open, Draft and unmerged. Its exact-head CI [#50731597724](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50731597724) passed **17/17 test files and 70/70 tests**, type-check/build and dependency audit with **0 vulnerabilities**. PR #33 contains the hardened manual-only Production workflow and updated owner-gated Preview workflow; those changes are not active on `main`. Neither PR has a submitted review yet.
>
> **Main-branch release risk:** `main` is at `9aafbecafe9c7706754119d8029ae7785af1162a`; its `.github/workflows/deploy.yml` still has `push: branches: [main]`. GitHub branch metadata reports `protected=false` and required-status-check enforcement `off`; the rulesets API returned no rulesets. The separate classic branch-protection endpoint was not readable with this integration (HTTP 403). Do not merge PR #30 while the push-triggered Production workflow remains active. Owner should enable/verify branch protection and review PR #33 before any release sequence.
>
> **Preview database:** isolated Preview D1 `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`) has migration ledger `0001`–`0010` with expected checksums, including migration 0010; `proposals.tax_evidence_ref` is `TEXT NOT NULL DEFAULT ''`. Last read-only verification reported **0 rows written**. All ten Preview agent roles remain disabled, no dry-run roles/tasks/runs exist, and both global pause flags remain true. Production remains outside the Preview-only 0010 approval.
>
> **Preview and QA:** integrated PR #30 Worker has not been deployed to Harbour Table Preview. Latest named Preview remains older demo-only Preview #5, source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`, not the integrated candidate. Owner-authenticated browser QA, non-owner denial, direct-navigation checks, responsive/accessibility checks, browser-network inspection and post-interaction Preview D1 audit remain **NOT RUN**.
>
> No merge, integrated Preview deployment, Production deployment/migration, agent activation or customer contact occurred in this status refresh.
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

This confirms that the dashboard foundation is deployed behind its Access policy. It does **not** mean the GitHub `main` branch is protected, the first-sale workflow is complete, or automated outreach is enabled.

## GitHub deployment workflow — PR #30 candidate only (not active on `main`)

The following steps describe only the hardened candidate workflow on PR #30. They are **not usable on `main` yet** because the default branch still has the older push-triggered Production workflow and does not define these inputs.

1. After an approved safety change is merged to `main`, open the repository's GitHub Actions tab.
2. Select `Deploy to Cloudflare` and use **Run workflow** on `main` only.
3. Supply the required `release_reference` (approved PR or change reference).
4. Set `owner_approved` to true only after the owner has explicitly authorized this exact Production release.
5. Set `production_schema_verified` to true only after checking that the live Production D1 schema and application migration ledger match the Worker version being released.
6. Confirm type-check, tests, build, dry run and deployment all pass.
7. Verify the Production Worker URL, owner-only sign-in and relevant read-only health checks after deployment.
8. In the PR #30 candidate workflow, the final step reads the deployed Worker settings from the Cloudflare API and verifies the Production D1 binding, `APP_ENV=production`, Access audience, and both Production Rate Limiting bindings (namespaces `91812002` / `91812004`, budgets 120 / 300 per 60 seconds). This is a read-only settings check; it does not alter bindings or data.
9. If the post-deploy settings check fails, treat the Worker as potentially already deployed: inspect the actual Worker settings and health before retrying. Do not assume a failed verification means the deployment was rolled back.

In the PR #30 candidate, deployment is manual-only. Routine pushes do not publish Production; dispatch from a feature branch is skipped. The job also skips unless the dispatch and re-run actors are both `SyedHassanali24` and both owner/schema attestations are true. It rejects blank or overlong release references. These safeguards are candidate-branch code, not the current `main` configuration.

The actor guard checks a GitHub login string, not the human's identity, device security or approval intent. Protect the owner GitHub account with strong authentication and restrict repository Actions permissions. The `owner_approved` and `production_schema_verified` inputs remain explicit owner attestations, not cryptographic approval artifacts. The candidate workflow independently verifies that the selected PR is merged into `main` at the exact requested commit and performs read-only Production D1 checks for the exact application migration ledger (0001–0010), checksums, and `proposals.tax_evidence_ref` column before dry-run/deploy. The attestations still require an informed human owner; they do not infer business approval or tax advice. After deployment it reads Worker settings back to verify the exact Production binding set, D1, environment, Access audience and rate-limit namespaces. Do not use this Production workflow to create Previews; those require a separately named Worker and isolated D1 database.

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
- The post-deploy Worker-settings readback requires a Cloudflare API token with an accepted Worker Scripts Read or Worker Scripts Write permission, in addition to the existing deployment and D1 read permissions.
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


## Current integrated-release status — 17 December 2026 (supersedes earlier Preview notes)

This section is the current operational record for PR #30. Earlier dated snapshots below are retained as history and must not be treated as current state.

### Preview database

- Preview D1: `autonomous-sales-hq-preview`, UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`.
- The owner-approved Preview ledger reconciliation has been completed and independently verified: migrations `0001`–`0010` are recorded with verified Git blob checksums.
- `proposals.tax_evidence_ref` exists as `TEXT NOT NULL DEFAULT ''`.
- Migration `0010_proposal_tax_evidence` checksum: `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`.
- Do not repeat the 0002–0009 ledger reconciliation or the 0010 ALTER/ledger insert. Re-read the schema and ledger before any future database operation; Production D1 remains untouched.

### Integrated Preview deployment

- The current PR #30 source contains the manual owner-gated Preview workflow at `.github/workflows/preview-harbour-table.yml`. It dispatches only from `main`, checks the exact open PR #30 head, requires the three Preview attestations, deploys with `cf previews deploy`, and performs no D1 migrations.
- This workflow is **not present on `main`**, so it cannot yet be dispatched from the default branch. No integrated PR #30 Preview deployment has been run.
- The existing stable Harbour Table Preview is older Preview #5, source `44565cac56fd22c2099d9d579de54b7ee0fc1977`; it is not the integrated candidate and must not be reported as one.
- The integrated Preview workflow probes `GET /health` (not `/api/health`). An Access challenge is not a passing authenticated health check.

### Main-branch Production release blocker

A fresh read-only GitHub check on 17 December 2026 found:

- `main` is not protected (`protected: false`); no repository rulesets were returned.
- `main` still contains `.github/workflows/deploy.yml` with a `push` trigger for `main` and the Production command `npx cf deploy --prebuilt`.
- The hardened manual-only Production workflow exists on the PR #30 branch, but is not active on `main` until an explicitly approved change is merged.
- Therefore, do not merge PR #30 or any helper PR, and do not change `main`, until a separate owner-approved deployment-safety change has made the main workflow and branch protections safe. A merge can currently trigger Production deployment.

### Validation snapshot

- PR #30 was open, Draft and unmerged at source head `e6900b3e3c1a2cb70b4a1caec411c70280d30e57` (verified 17 December 2026).
- Exact-head CI run `50043122619` completed successfully on `e6900b3e3c1a2cb70b4a1caec411c70280d30e57` (CI run #737).
- Browser owner sign-in, non-owner denial, responsive, keyboard, zoom, screen-reader, live network and post-interaction D1 checks remain NOT RUN.

No Production deployment, Production D1 write, agent activation or customer contact is authorized by this status note.


## Release status refresh — 19 December 2026

This section supersedes older release statements above where they describe the integrated Preview workflow as absent from `main`.

### Current GitHub release state

- `main` is `9aafbecafe9c7706754119d8029ae7785af1162a` and is still reported as `protected=false`.
- PR #32, which adds the owner-gated integrated Preview workflow, merged on 18 December 2026. `.github/workflows/preview-harbour-table.yml` is now present on `main`. The workflow remains manual and attestation-gated; availability does not mean it has been dispatched.
- PR #33 is the current Production-safety proposal: open, Draft, unmerged, and reported mergeable/clean. It removes the `push: branches: [main]` trigger from the proposed Production workflow and adds read-only schema/ledger preflight checks. It has not been merged or dispatched.
- The actual `main` `.github/workflows/deploy.yml` still has a `push` trigger for `main` and `workflow_dispatch`. Until PR #33 or an equivalent owner-approved safety change is merged, a push to `main` can still initiate a Production deployment.
- PR #30's current application/security/test head `2675d53c2679eb702d5387263d28c5b111093907` passed exact-head CI [#50476829449](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50476829449): **69/69 test files and 443/443 tests**, Worker TypeScript/binding generation and build. The committed `package-lock.json` installs cleanly with `npm ci`; `npm audit --audit-level=high` found **0 vulnerabilities**. Vitest is pinned to `5.1.2` (manifest range `^5.1.2`) and file-worker concurrency is capped at four for the Miniflare/D1 integration suite. CI, Preview and manual Production workflows all use `npm ci` plus the high/critical audit gate, with static regression coverage for the commands and their ordering. Earlier full-suite attempts exposed a local Worker HTTP/D1 `EPIPE` under high default parallelism; the recent four-worker runs passed. Continue monitoring rather than treating a green run as proof of permanent flake elimination.
- The integrated Preview D1 ledger/schema prerequisite was previously reconciled and independently verified for migrations `0001`–`0010`, including `proposals.tax_evidence_ref TEXT NOT NULL DEFAULT ''` and the approved 0010 checksum. Re-read the live Preview ledger/schema before any future operation; do not repeat those writes blindly.

### Deployment status and next sequence

- No integrated PR #30 Preview deployment has been run in this work. The older Harbour Table Preview is not the integrated application and must not be reported as such.
- No Production deployment, rollback, Production D1 mutation or migration, Preview deployment, agent activation or customer outreach occurred.
- Keep PR #30 Draft/unmerged. Do not merge it while the Production push trigger remains active on `main`; classic branch-protection status is unverified here.
- The next release-safety gate remains a separately owner-approved merge of PR #33 (or equivalent) and a separately verified branch-protection setup. Only then consider the manual owner-gated Preview workflow with the exact reviewed candidate SHA and attestations.
- Browser-based owner login, non-owner denial, responsive/keyboard/zoom/screen-reader QA, live network checks and post-interaction D1 verification remain NOT RUN.

### Commercial readiness remains separate from code readiness

The latest documented read-only Production sales snapshot is dated 17 December 2026; it recorded five researched businesses/five contacts, sixteen unverified source rows, no approved source registry, no permission/discovery/conversation/proposal/deal records, no active published service/package, and an unverified agency identity. Treat this as the last dated audit snapshot, not a fresh 19 December D1 check.

Before any customer quote or first-sale pilot, the owner must still confirm the trading/legal identity, obtain qualified tax classification advice for the actual services, finalize deliverables/exclusions/capacity/pricing/payment/cancellation/support terms, approve the service/package, then conduct a real discovery conversation and record only explicit customer facts and channel-specific permission. Proposals remain internal-only in the current application; internal approval does not send or deliver a proposal to a customer.

No action in this refresh changes those commercial gates or authorizes external contact.


## Exact-head verification refresh — 20 December 2026

- Candidate branch `integration/sales-hq-owner-review-candidate`, head `4fffb328b447c815ff9ca4808091035bf701abfb`, passed exact-head CI run [#50541546582](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50541546582): **69/69 test files and 451/451 tests passed**.
- Dependency installation, high/critical npm audit, Worker TypeScript/binding generation and Worker build passed. The audit step completed successfully.
- Regression coverage confirms that a proposal already linked to a legacy `open` deal cannot be accepted into a second deal; the HTTP path returns conflict and leaves the existing deal, acceptance-event table and audit log unchanged.
- The date-sensitive future-discovery test now uses `2099-12-31` for a deterministic future fixture.
- This validation is CI-only. It did **not** deploy Preview or Production, query or mutate remote D1, apply migrations, activate agents/schedulers, contact customers, or modify AFSANA.
- PR #30 remains Draft/open/unmerged. PR #33 remains a separate Draft/open/unmerged Production-safety prerequisite. The `main` branch's classic branch-protection status remains unverified here, and its current Production workflow still has a push trigger; do not push/merge to `main` until the release-safety sequence is separately approved and completed.
- Authenticated Preview browser QA, role-denial checks, responsive/accessibility checks, live-network/cache validation and post-interaction D1 verification remain outstanding; CI passing does not substitute for those checks.
