# Harbour Table Demo — Release QA Record

**Feature branch:** feat/harbour-table-demo  
**Pull request:** #27  
**Current state:** Draft / not merged / not deployed to production  
**Preview state:** Isolated Cloudflare Preview deployment succeeded for commit `eecb5c987958ec0acd1069ace8bf7305abe277e6` (workflow run #3, 15 December 2026).  
**Latest branch head:** `4ab0b5c7f8189a47bb656c88001f8a1f08b1efac`; this commit changes planning documentation only, so the source-filtered Preview workflow did not redeploy it.  
**Automated CI:** PASS on latest branch head (push run #275); typecheck, tests and production build passed on the deployed source commit as well.  
**Manual QA:** NOT YET RUN.

## Preview deployment evidence

- Stable URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev
- Unique deployment URL: https://85864051-autonomous-sales-hq.eastwala12.workers.dev
- Isolated Preview D1: `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`), as recorded in the PR deployment evidence.
- Preview-only Access audience and isolated environment metadata were recorded in the successful deployment evidence.
- The latest commit is documentation-only; no app source/config changes since the deployed source commit were identified in its commit diff.

## Automated validation evidence

- Latest branch-head CI push run #275: success.
- Preview deployment workflow run #3 for `eecb5c987958ec0acd1069ace8bf7305abe277e6`: success.
- CI for the deployed source commit: success (typecheck, unit tests and Cloudflare build).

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
1. The isolated Preview's Worker identity, D1 binding, Access policy, routes and triggers are independently re-verified.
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
