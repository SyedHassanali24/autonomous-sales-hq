# Harbour Table — Isolated Preview Deployment Gate

**Date:** 16 December 2026  
**Feature branch:** `feat/harbour-table-demo`  
**Status:** Latest Preview deployment #4 succeeded for source commit `e417a4f6644b6c53f1cafa097940307cf25f75e1`; Cloudflare API readback confirms its Preview D1 binding and Preview Access audience. Latest app/test source head is `9b967982c860cd2de562a049effd8dfd795bbaf9`; later commits only update/fix the accessibility test. Browser/manual QA remains incomplete. PR #27 remains draft.

## Production boundary

The production configuration must not be used as a preview deployment target. The production Worker, D1, scheduled trigger, routes and secrets must remain unchanged.

The isolated Preview deployment evidence in PR #27 records:
- Preview URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev
- Latest unique deployment URL (Preview deployment #4): https://f825aecc-autonomous-sales-hq.eastwala12.workers.dev
- Dedicated synthetic-only Preview D1: `autonomous-sales-hq-preview` (`5498bec6-1d49-4ce7-89c5-f61761670ad2`)
- Preview-only Access audience and `APP_ENV=preview` metadata.
- Preview workflow run #4 (`49716588612`) completed successfully for commit `e417a4f6644b6c53f1cafa097940307cf25f75e1`; Cloudflare API confirms deployment #4 is the latest Preview deployment.

The latest PR head is `9b967982c860cd2de562a049effd8dfd795bbaf9`. Three commits after deployed Preview source `e417a4f6644b6c53f1cafa097940307cf25f75e1` modify only `tests/harbourTableAccessibility.test.ts`; the demo component, CSS, Worker and Preview config are unchanged after deployment. CI push run #49717237856 and pull_request run #49717244541 both passed on this latest head, including type-check, unit tests and Cloudflare build.

## Independent Cloudflare verification — 16 December 2026

Read-only Cloudflare API checks confirmed:

- Preview `harbour-table-demo` exists with Preview ID `c2125407bcb34ffc87372dca4f1154bc` and the expected stable URL.
- Latest Preview deployment #4 is commit `e417a4f6644b6c53f1cafa097940307cf25f75e1`; deployment environment sets `APP_ENV=preview` and binds `DB` to Preview D1 `5498bec6-1d49-4ce7-89c5-f61761670ad2`.
- Separate Access application `e7224ed0-99dc-4da3-a88d-171a4a8a3a16` targets `preview_worker`; its only Allow policy restricts access to the workspace owner email.
- Preview D1 contains 30 migrated tables. Read-only audit found zero rows in businesses, contacts, contact_permissions, discovery_records, deals, proposals and tasks; the members table contains one active owner membership for the owner-only Preview workspace.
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
