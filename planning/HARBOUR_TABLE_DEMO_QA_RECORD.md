# Harbour Table Demo — Release QA Record

## Current verified status — 21 December 2026

This dated snapshot supersedes earlier status lines in this record where they conflict.

- Integrated candidate: PR #30, branch `integration/sales-hq-owner-review-candidate`, exact head `292009d5c8d461c4c5a41179a39def35f0d02108`. PR #30 is open, Draft and unmerged.
- Exact-head CI run [#50731717026](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50731717026) passed **70/70 test files and 471/471 tests**, Worker/TypeScript type-check, Worker build and dependency audit with **0 vulnerabilities**.
- Preview D1 `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`) was independently verified read-only: migration ledger 0001–0010 is complete, including migration 0010 checksum `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`; `proposals.tax_evidence_ref` is `TEXT NOT NULL DEFAULT ''`. This is **Preview-only**; Production remains on 0001–0009 and migration 0010 is not applied there.
- Preview D1 remains a clean isolated QA workspace: all ten seeded agent roles are disabled; global agent pause and outbound pause are true; task and run counts are zero. The database contains no Production sales data.
- The current integrated PR #30 Worker has **not** been deployed to Harbour Table Preview. The latest named Preview remains the older demo-only Preview #5, source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`, and must not be used as evidence that the integrated Worker is running.
- The integrated Preview workflow is manual-only and owner-gated; it requires the exact current open PR #30 head and three explicit Preview attestations. The deployment workflow is not being dispatched by this documentation refresh.
- Manual browser QA remains **NOT RUN**: owner sign-in, non-owner denial, direct-navigation authorization, 360px/390px responsive layout, tablet/desktop, keyboard/focus, 200% zoom, screen reader, existing-dashboard regression, browser-network capture and post-interaction Preview D1 audit still require evidence.
- PR #30 and PR #33 remain Draft/unmerged. No merge, integrated Preview deployment, Production deployment/migration, agent activation or customer contact occurred in this refresh.


**Feature branch:** feat/harbour-table-demo  
**Pull request:** #27  
**Current state:** Draft / not merged / not deployed to production  
**Preview state:** Isolated native Cloudflare Preview deployment #5 succeeded for app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977` (Preview workflow run #6 / GitHub run `49737066217`, 16 December 2026).  
**Integrated candidate:** PR #30, branch `integration/sales-hq-owner-review-candidate`, head `5a5d469f3e0367005c65046504fd5ccd59f3288f` (draft / unmerged / not deployed).  
**Preview deployment:** Named Preview #5 remains deployed from demo-only app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`. It does **not** include the later integrated JWT, contact-permission, tax-evidence or sale-verification changes in PR #30. No integrated Preview deployment has been run.  
**Automated CI:** PASS on exact integrated head `5a5d469f3e0367005c65046504fd5ccd59f3288f`, CI run #405 (`49745109821`): 24 test files / 116 tests passed, plus Worker/TypeScript type-check and Cloudflare build.  
**Manual QA:** NOT YET RUN.

## Independent Cloudflare verification — 16 December 2026

- Preview ID `c2125407bcb34ffc87372dca4f1154bc`, slug `harbour-table-demo`; latest Preview deployment #5 is commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`.
- Deployment environment reports `APP_ENV=preview`; `DB` is bound to Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`, not production D1.
- Separate Access app ID `e7224ed0-99dc-4da3-a88d-171a4a8a3a16`, destination `preview_worker`; its sole Allow policy is owner-email restricted.
- Preview D1 has 30 migrated tables. Read-only counts are zero for businesses, contacts, contact permissions, discovery records, deals, proposals and tasks. The members table contains one active owner membership for the Preview owner-only workspace; no customer or staff records are present. The latest audit after deployment #5 returned `rowsWritten=0`.
- Production Worker architecture remains separate and still shows its production D1 binding and 15-minute schedule. These are not evidence of Preview using production D1; the Preview deployment metadata explicitly overrides DB to the Preview database.
- This confirms configuration-level isolation. A read-only Access policy-test API attempt returned `invalid_user_id`, so policy configuration is confirmed but actual owner allow/non-owner deny behavior remains untested. The generic parent Worker version-preview URL reports production D1 and is a different endpoint; do not use it for Harbour Table QA. Browser-level network, auth and UI testing remain pending.

## Preview deployment evidence

- Stable URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev
- Latest unique deployment URL (Preview deployment #5): https://b3bbbdeb-autonomous-sales-hq.eastwala12.workers.dev
- Isolated Preview D1: `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`), as recorded in the PR deployment evidence.
- Live Cloudflare Preview deployment #5 confirms `APP_ENV=preview`, Preview-only Access audience `3a560b8d…`, and `DB` bound to the dedicated Preview D1 UUID above.
- Cloudflare Access application `Autonomous Sales HQ Previews — Owner Only` uses destination type `preview_worker` and has an Allow policy for the workspace owner identity only.
- Read-only Preview D1 audit confirms 30 migrated tables and zero rows in businesses, contacts, contact_permissions, discovery_records, deals, proposals and tasks. The only member row is the active owner membership used for the owner-only Preview workspace.
- Preview #5 remains the demo-only Preview source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`. Integrated PR #30 changes App.tsx and Worker to add JWT, contact-permission, tax-evidence and sale-verification gates; therefore Preview #5 is not the integrated candidate and cannot validate those changes.

## Automated validation evidence

- Integrated candidate CI run #405 (`49745109821`) on head `5a5d469f3e0367005c65046504fd5ccd59f3288f`: success; 24 test files / 116 tests, Worker/TypeScript type-check and Cloudflare build passed.
- Preview deployment workflow run #6 (`49737066217`) for `44565cac56fd22c2099d9d579de54b7ee0fc1977`: success; Cloudflare Preview deployment number is #5 (`b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297`). Cloudflare API readback confirms this is the latest Preview deployment.
- CI for Preview #5 app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977` passed via Preview workflow run #6. The later integrated PR #30 head independently passed CI #398; no Preview deployment exists yet for that integrated source.

## Manual checks still required

| Check | Status | Evidence needed |
|---|---|---|
| 360px narrow mobile layout | Not run | Screenshot / live preview |
| 390px mobile layout | Not run | Screenshot / live preview |
| Tablet layout | Not run | Screenshot / live preview |
| Desktop layout | Not run | Screenshot / live preview |
| No horizontal overflow | Not run | Visual/browser check |
| Keyboard-only navigation | Not run | Tab / Shift+Tab / Enter test |
| Visible focus states | Not run | Keyboard screenshot |
| 200% zoom / text reflow | Not run | Browser check |
| Screen-reader labels and menu filters | Not run | Accessibility tree / screen reader |
| Owner role sees Demo Lab | Not run | Owner test account |
| Non-owner does not see Demo Lab | Not run | Non-owner test account |
| Existing dashboard sections unaffected | Not run | Before/after regression |
| No unexpected network requests or D1 writes | Not run | Browser network + D1 audit |

## Release gate

Do not merge or deploy to production until:
1. Re-check Preview Worker/preview destination, D1 binding, Access policy, routes and triggers after any deployment/config change.
2. The full manual QA checklist is completed against the actual Preview.
3. Owner and non-owner visibility is verified with real test accounts, including direct navigation.
4. Existing Sales HQ navigation and CRM workflows pass regression.
5. The owner explicitly approves the release.

## Safety boundaries

- Harbour Table is fictional sample content.
- No real restaurant identity, logo, menu, photos, address, phone, reviews or customer data are embedded.
- No messages, payments, analytics beacons, external APIs or D1 writes are implemented by the demo component, based on static source review; confirm with browser network and D1 audit during manual QA.
- No AFSANA site or assets are changed.
- No customer outreach or sale is claimed.
- Production Worker, production D1, routes and schedules must remain untouched.


## Integrated candidate Preview schema gate — read-only check, 16 December 2026

A read-only D1 Studio check against the isolated Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2` confirmed:
- The application migration ledger currently reaches `0009_owner_reviewed_proposals`; migration `0010_proposal_tax_evidence` has no row.
- The `proposals` table does not yet contain `tax_evidence_ref`.
- The read-only queries reported `rowsWritten=0`.

**Consequence:** do not deploy/test integrated PR #30 against Preview #5 until the Preview D1 has an explicitly approved, controlled application of migration 0010 and its ledger checksum is independently verified. This is a Preview-only schema prerequisite; it does not authorize a production migration. No D1 write was performed.


## Integrated candidate refresh — 16 December 2026

- Current integrated PR #30 branch head: `c4d020f8c817081c95768b1eeeaaf1daa35b4329`.
- Exact-head CI run #407 (`49745293926`) passed dependency installation, Worker/TypeScript type-check, unit tests and Cloudflare production build.
- Application/test-code head `5a5d469f3e0367005c65046504fd5ccd59f3288f` passed CI #405 (`49745109821`): 24 test files and 116 tests, type-check and Cloudflare build. Commits after that code head were documentation-only; the exact latest documentation head was revalidated by #407.
- Rechecked the integrated migration file: Git blob SHA `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`. The Preview D1 ledger still ends at `0009_owner_reviewed_proposals`, and `proposals.tax_evidence_ref` is absent. Read-only checks wrote zero rows. Do not deploy PR #30 to Preview until the owner explicitly approves the Preview-only migration and checksum verification.
- Production D1 read-only preflight also confirms migrations `0001`–`0009` only and no `tax_evidence_ref` column. No production write or deployment was performed.
- Manual browser QA remains NOT RUN: owner sign-in/non-owner denial, responsive layout, keyboard, zoom, screen-reader, network and regression evidence are still required.
- The separate Live Agent Office / animated AI-agent floor concept is **not included** in this candidate and remains deferred. No new agent-office UI or generated reference art has been committed.
