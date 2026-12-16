# Harbour Table Demo — Release QA Record

**Feature branch:** feat/harbour-table-demo  
**Pull request:** #27  
**Current state:** Draft / not merged / not deployed to production  
**Preview state:** Isolated native Cloudflare Preview deployment #5 succeeded for app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977` (Preview workflow run #6 / GitHub run `49737066217`, 16 December 2026).  
**Latest branch head:** `41aafb1bada8e1fc92906afc99b6a4923ffab242`. Seven commits after Preview deployment #5 were compared against deployed app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`; the changed paths are QA/deployment documentation and tests only. No application source, static assets, or Cloudflare config changed. The deployed App.tsx and shared owner-only role guard therefore match the current branch source.  
**Automated CI:** PASS on latest branch head `41aafb1bada8e1fc92906afc99b6a4923ffab242` (push run #49738636887 and pull_request run #49738642881; type-check, unit tests and Cloudflare build all succeeded).  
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
- Seven commits after deployed app source #5 change QA/deployment documentation and tests only; the current branch head includes the same App.tsx, shared role guard, Worker, Preview config and static assets deployed by Preview #5.

## Automated validation evidence

- Latest branch-head CI push run #49738636887 and pull_request run #49738642881: success. Both jobs completed type-check, unit tests and Cloudflare build successfully.
- Preview deployment workflow run #6 (`49737066217`) for `44565cac56fd22c2099d9d579de54b7ee0fc1977`: success; Cloudflare Preview deployment number is #5 (`b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297`). Cloudflare API readback confirms this is the latest Preview deployment.
- CI for deployed app-source commit `44565cac56fd22c2099d9d579de54b7ee0fc1977`: success (type-check, unit tests and Cloudflare build via Preview workflow run #6); latest branch-head CI including added tests also passed in push run #49738636887 and PR run #49738642881.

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
