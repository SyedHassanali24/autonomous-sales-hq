# Harbour Table — Isolated Preview Deployment Gate

**Date:** 16 December 2026  
**Feature branch:** `feat/harbour-table-demo`  
**Status:** Preview deployment succeeded for source commit `eecb5c987958ec0acd1069ace8bf7305abe277e6`; Cloudflare API verification confirms Preview D1 and owner-only Access configuration. Browser/manual QA remains incomplete. PR #27 remains draft.

## Production boundary

The production configuration must not be used as a preview deployment target. The production Worker, D1, scheduled trigger, routes and secrets must remain unchanged.

The isolated Preview deployment evidence in PR #27 records:
- Preview URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev
- Unique deployment URL: https://85864051-autonomous-sales-hq.eastwala12.workers.dev
- Dedicated synthetic-only Preview D1: `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`)
- Preview-only Access audience and `APP_ENV=preview` metadata.
- Preview workflow run #3 completed successfully for commit `eecb5c987958ec0acd1069ace8bf7305abe277e6`.

The latest PR head recorded on 16 December 2026 is `3de921a89cdd921a85e8cc2a3bddc71c61427634`. Its changes after the deployed source commit are documentation-only; the source-filtered Preview workflow therefore did not redeploy. CI push run #292 and pull_request run #293 both passed on this latest head, including type-check, unit tests and Cloudflare build. No application source/config change after the deployed source commit is recorded.

## Independent Cloudflare verification — 16 December 2026

Read-only Cloudflare API checks confirmed:

- Preview `harbour-table-demo` exists with Preview ID `c2125407bcb34ffc87372dca4f1154bc` and the expected stable URL.
- Latest Preview deployment #3 is commit `eecb5c987958ec0acd1069ace8bf7305abe277e6`; deployment environment sets `APP_ENV=preview` and binds `DB` to Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`.
- Separate Access application `e7224ed0-99dc-4da3-a88d-171a4a8a3a16` targets `preview_worker`; its only Allow policy restricts access to the workspace owner email.
- Preview D1 contains 30 migrated tables; key business/contact/permission/discovery/deal/proposal/member/task tables all have zero rows.
- The production Worker continues to show its production D1 binding and 15-minute schedule. Preview deployment metadata independently shows the Preview D1 override; do not confuse the parent Worker's production configuration with the Preview deployment's bindings.

This is configuration-level verification only. Browser access, actual owner/non-owner sign-in, network inspection and interactive UI/accessibility tests remain unverified.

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
| 360px and 390px mobile | No clipping or horizontal scroll | NOT RUN |
| Tablet and desktop | Layout adapts; dashboard unaffected | NOT RUN |
| Keyboard | All controls reachable; focus visible; filters operable | NOT RUN |
| 200% zoom | Content reflows without loss | NOT RUN |
| Screen reader | Navigation, headings, filter state and notices announced meaningfully | NOT RUN |
| Owner account | Demo Lab visible and opens | NOT RUN |
| Non-owner account | Demo Lab hidden and direct route denied | NOT RUN |
| Demo interactions | Filters work; enquiry notice is local only | NOT RUN |
| Network inspection | No unexpected external calls, message sends or payment calls | NOT RUN |
| D1 audit | Only synthetic Preview DB touched; no production writes | NOT RUN |
| Regression | Existing dashboard, CRM, login and navigation still work | NOT RUN |

## Release decision

Keep PR #27 draft. Do not merge, deploy to production, or announce the demo as customer-ready until:
- isolated Preview boundaries are independently verified;
- the entire manual QA matrix is completed with evidence;
- defects are fixed and CI passes on the final source commit;
- the owner explicitly approves release.

No customer outreach, CRM mutation, production change or production deployment is authorized by this document.
