# Harbour Table Demo — Release QA Record

**Feature branch:** feat/harbour-table-demo  
**Pull request:** #27  
**Current state:** Draft / not merged / not deployed  
**Automated CI:** PASS (dependency install, TypeScript check, unit tests, Cloudflare production build)  
**Manual QA:** NOT YET RUN

## Automated validation evidence

GitHub Actions quality job completed successfully for commit `f1d10a8774d58ace1fad3a3ee6b7dec1c50c2878` on 15 December 2026.

- Dependency installation: PASS
- TypeScript check and Worker type generation: PASS
- Unit tests: PASS
- Cloudflare production build: PASS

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

Do not merge or deploy until:
1. An isolated preview deployment is available without replacing the active production Worker.
2. The full manual QA checklist is completed.
3. Owner and non-owner visibility is verified with real test accounts.
4. Existing Sales HQ navigation and CRM workflows pass regression.
5. The owner explicitly approves the release.

## Safety boundaries

- Harbour Table is fictional sample content.
- No real restaurant identity, logo, menu, photos, address, phone, reviews or customer data are embedded.
- No messages, payments, analytics beacons, external APIs or D1 writes are implemented by the demo component.
- No AFSANA site or assets are changed.
- No customer outreach or sale is claimed.
