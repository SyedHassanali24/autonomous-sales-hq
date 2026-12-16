# Harbour Table — Isolated Preview Deployment Gate

**Date:** 16 December 2026  
**Integrated branch:** `integration/sales-hq-owner-review-candidate`  
**Status:** The named Preview deployment #5 remains the older demo-only app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`; it is not the integrated PR #30 candidate. PR #30 is still draft/unmerged at current docs head `150af903ac80b688bb97f4c93465515f211d7a82`. The integrated candidate now has a manual owner-only Preview workflow with ledger/migration/deploy attestations, but no integrated Preview deployment has been run. Preview D1 ledger reconciliation and migration 0010 remain unapproved; browser/manual QA is incomplete.

## Production boundary

The production configuration must not be used as a preview deployment target. The production Worker, D1, scheduled trigger, routes and secrets must remain unchanged.

The isolated Preview deployment evidence in PR #27 records:
- Preview URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev
- Latest unique deployment URL (Preview deployment #5): https://b3bbbdeb-autonomous-sales-hq.eastwala12.workers.dev
- Dedicated synthetic-only Preview D1: `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`)
- Preview-only Access audience and `APP_ENV=preview` metadata.
- Preview workflow run #6 (`49737066217`) completed successfully for app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`; Cloudflare API confirms Preview deployment #5 (`b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297`) is the latest named Preview deployment.

Latest application/test-code head is `32af2899cbcedd6a9c2e4e07417a2fdf42bacc7c` in PR #30. Exact-head CI #479 (`49760354962`) passed: 31 test files / 175 tests, Worker/TypeScript type-check and Cloudflare build. Current docs head `150af903ac80b688bb97f4c93465515f211d7a82` is undergoing exact-head CI #480. The source deployed in Preview #5 is older demo-only code; it is not a Preview of the integrated candidate.

## Independent Cloudflare verification — 16 December 2026

Read-only Cloudflare API checks confirmed:

- Preview `harbour-table-demo` exists with Preview ID `c2125407bcb34ffc87372dca4f1154bc` and the expected stable URL.
- Latest Preview deployment #5 is commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`; deployment environment sets `APP_ENV=preview`, binds `DB` to Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`, and carries Preview audience `3a560b8dba044bb6bb4c697c6ef63c7d1d79df535c48dedce28f86814050407b`.
- Separate Access application `e7224ed0-99dc-4da3-a88d-171a4a8a3a16` targets `preview_worker`; its only Allow policy restricts access to the workspace owner email.
- Preview D1 contains 30 migrated tables. Read-only audit after Preview #5 found zero rows in businesses, contacts, contact_permissions, discovery_records, deals, proposals and tasks; the members table contains one active owner membership for the owner-only Preview workspace. The latest read-only SQL returned `rowsWritten=0`.
- The production Worker continues to show its production D1 binding and 15-minute schedule. Preview deployment metadata independently shows the Preview D1 override; do not confuse the parent Worker's production configuration with the Preview deployment's bindings.

This is configuration-level verification only. A read-only Cloudflare Access policy-test request returned `invalid_user_id`; the policy rule is confirmed, but actual identity allow/deny is untested. The unauthenticated Preview URL could not be opened by the web fetch tool; that is not evidence of Access denial. Browser owner/non-owner sign-in, network inspection and interactive UI/accessibility tests remain unverified.

## Required post-deploy verification

The deployment record is not a substitute for independent verification. Confirm the following against the actual Preview before release:

1. **Worker identity:** confirm the preview destination is isolated from the production Worker.
2. **D1:** confirm only the dedicated Preview D1 is bound and used; no production customer data is copied.
3. **Triggers:** confirm no scheduled trigger exists on Preview.
4. **Access:** confirm a separate Access application/policy protects Preview and only the owner/named QA testers are allowed.
5. **Secrets and integrations:** confirm production messaging, payment, customer-data and agent credentials are not present or active.
6. **Routes/domains:** confirm no production route or custom domain was changed.
7. **Network and data audit:** inspect browser network activity and Preview D1 before/after QA; confirm no unexpected external calls or production writes.
8. **Cleanup:** retain a documented removal plan for Preview Worker, Access app and Preview D1 after QA.

## Manual QA execution record

Only mark a check PASS after testing the actual isolated Preview and recording evidence.

| Check | Expected result | Evidence / status |
|---|---|---|
| Preview Worker destination | Named Harbour Table Preview uses the dedicated preview_worker destination | CONFIG PASS — Access app read-back |
| Preview D1 binding | Named Preview uses only synthetic Preview D1 | CONFIG PASS — deployment #5 binding read-back |
| Preview data baseline | No real business/customer data and no writes during audit | PASS — zero target rows; read-only query reports rowsWritten=0 |
| Preview Cron | No scheduled job runs in Preview | SOURCE CONFIG PASS — `isPreview ? []`; Cloudflare Preview deployment response does not expose a direct per-preview schedule listing |
| Access policy configuration | One Allow policy, owner email only | CONFIG PASS — app/policy read-back |
| Owner sign-in | Owner can authenticate and open Demo Lab | NOT RUN — needs a real owner browser session |
| Non-owner denial | Non-owner is denied by Access and cannot open Demo Lab | NOT RUN — no test identity/session available |
| 360px and 390px mobile | No clipping or horizontal scroll | NOT RUN |
| Tablet and desktop | Layout adapts; dashboard unaffected | NOT RUN |
| Keyboard | All controls reachable; focus visible; filters operable | NOT RUN |
| 200% zoom | Content reflows without loss | NOT RUN |
| Screen reader | Navigation, headings, filter state and notices announced meaningfully | NOT RUN |
| Demo interactions | Filters work; enquiry notice is local only | NOT RUN — browser interaction pending |
| Network inspection | No unexpected external calls, message sends or payment calls | STATIC TEST PASS; live browser network capture NOT RUN |
| Dashboard regression | Existing dashboard, CRM, login and navigation still work | NOT RUN |
| Post-interaction D1 audit | Only synthetic Preview DB touched; no unexpected rows | NOT RUN — no interactive QA has been performed |

## Release decision

Keep PR #27 draft. Do not merge, deploy to production, or announce the demo as customer-ready until:
- isolated Preview boundaries are independently verified;
- the entire manual QA matrix is completed with evidence;
- defects are fixed and CI passes on the final source commit;
- the owner explicitly approves release.

No customer outreach, CRM mutation, production change or production deployment is authorized by this document.


## Latest named Preview #5 verification — 16 December 2026

Cloudflare API readback of the named native Preview confirms:
- Preview ID `c2125407bcb34ffc87372dca4f1154bc`, slug `harbour-table-demo`.
- Latest deployment #5: `b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297`, unique URL `https://b3bbbdeb-autonomous-sales-hq.eastwala12.workers.dev`, source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`.
- Deployment environment: `APP_ENV=preview`; D1 binding is the dedicated synthetic-only Preview DB `5498bec6-1d49-4ce7-89c5-f61761670ad2`; Access audience matches the separate Preview Access app.
- The parent Worker's generic version-preview URL is a distinct endpoint and reports production D1; do not use that URL for Harbour Table QA.
- Preview D1 read-only row counts: businesses, contacts, contact permissions, discovery records, deals, proposals and tasks are zero; members has the single owner membership. Query metadata reports zero rows written.
- Preview #5 source includes the owner-only shared role guard. Later test-only commits add role-access and demo-isolation checks; no application source/config/assets changed after #5.
- Integrated PR #30 exact-head CI #405 (`49745109821`) passed: 24 test files / 116 tests, Worker/TypeScript type-check and Cloudflare build. No integrated Preview deployment has yet been run.

This still does not verify actual browser sign-in, non-owner denial, viewport behavior, keyboard/screen-reader behavior or browser network activity. Keep those manual rows NOT RUN until evidence exists.


## Current integrated candidate — Preview schema and deployment gate, 16 December 2026

The current integrated candidate is draft PR #30 on integration/sales-hq-owner-review-candidate. The latest application/test head 32af2899cbcedd6a9c2e4e07417a2fdf42bacc7c passed CI #479 with 31 test files / 175 tests, Worker type-check and Cloudflare build. The manual owner-gated Preview workflow and tests passed CI #471/#472. First-visit field card and playbook link passed CI #483/#484. Current docs head 4a3844673c1b9a0a412eafd4d2329369782efced passed CI #484 with 31 test files / 175 tests.

### Preview D1 read-only findings

Preview D1 UUID: 5498bec6-1d49-4ce7-89c5-f61761670ad2.

- Schema objects sampled for migrations 0003–0009 exist.
- schema_migrations has 0001_initial but is missing 0002_migration_tracking.
- Rows 0003–0009 exist with literal pending checksums.
- proposals.tax_evidence_ref and migration 0010 ledger row are absent.
- Production D1 separately contains the 0002 row and actual migration hashes for 0003–0009. These match current Git blob SHAs.
- All preflight queries were read-only; zero rows were written.

### Required owner-gated sequence

1. Obtain explicit approval to reconcile the Preview ledger: insert the missing 0002 row using its verified Git blob SHA; conditionally update the seven 0003–0009 pending hashes to their verified Git blob SHAs. Verify all eight rows independently.
2. Obtain separate explicit approval to apply migration 0010's one-column tax_evidence_ref alteration and exact checksum ledger row. Re-read the migration file SHA immediately before the operation.
3. Verify the column and 0010 ledger row read-only.
4. Obtain separate explicit approval for integrated Preview deployment.
5. Dispatch the new .github/workflows/preview-harbour-table.yml manually from main, as the owner account, with release reference and all three attestations true: preview_ledger_reconciled, preview_migration_0010_applied, preview_deploy_approved. The workflow has no push trigger and performs no D1 migrations.
6. Complete real browser QA: owner login, non-owner denial, end-to-end flows, responsive, keyboard, zoom, screen-reader and network checks.

No step in this sequence is authorized by a generic continue. No Preview or production D1 write, migration, integrated Preview deployment, PR merge, or production deployment has occurred. Live Agent Office UI remains deferred and all agent/outbound controls remain paused.
