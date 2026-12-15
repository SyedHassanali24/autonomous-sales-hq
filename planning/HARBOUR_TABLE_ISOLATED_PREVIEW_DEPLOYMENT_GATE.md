# Harbour Table — Isolated Preview Deployment Gate

**Date:** 15 December 2026  
**Feature branch:** `feat/harbour-table-demo`  
**Status:** Plan only. No preview Worker has been created or deployed.

## Why the existing production deployment path must not be used

The current `cloudflare.config.ts` on this branch declares:
- Worker name: `autonomous-sales-hq`
- D1 binding: production database `autonomous-sales-hq` (existing production database ID)
- Scheduled trigger: every 15 minutes
- Static Assets attached to the Worker

The repository's current `Deploy to Cloudflare` workflow is restricted to `main` pushes or manual dispatch, and runs `cf deploy --prebuilt`. It is a production deployment workflow, not a PR preview workflow.

**Therefore:** do not run the existing deployment workflow against this feature branch and do not use a Worker version preview as a substitute for an isolated environment until the database and scheduled-trigger boundaries have been verified. A deployment to the same Worker can change the active version/traffic, and the branch config still points at production D1.

## Required isolation design before any preview

Create a separate preview configuration and use a distinct Worker name, for example `autonomous-sales-hq-harbour-preview`. The exact name is subject to a collision check before creation.

1. **Separate Worker identity:** use a new preview Worker, never the production Worker name.
2. **Separate D1:** create a dedicated preview D1 database and bind only that database to the preview Worker. Do not copy production customer data. Seed only synthetic test users, roles and records.
3. **No scheduled trigger:** omit the 15-minute scheduled trigger from preview unless a specific test requires it and is explicitly approved.
4. **Access control:** protect preview with a separate Cloudflare Access application/policy, limited to the owner and named QA testers. Do not make it public.
5. **Secrets and integrations:** do not copy production secrets, messaging integrations, payment credentials or customer contact data. Disable outbound agents and all message/payment integrations.
6. **Static assets:** upload the feature branch's static assets only to the preview Worker.
7. **Deployment workflow:** add a separate manual-only preview workflow that accepts only the feature branch, runs typecheck/tests/build, deploys only the preview Worker, and prints the preview URL. It must never invoke production deploy.
8. **Post-deploy audit:** verify preview Worker name, D1 binding, routes/domains, Access policy, triggers, logs and version. Confirm no production D1 writes or outbound network calls.
9. **Cleanup:** document how to remove the preview Worker, Access app and preview database after QA, retaining no production data.

## Manual QA execution record

Only mark a check PASS after testing the actual isolated preview and recording evidence.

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
| D1 audit | Only synthetic preview DB touched; no production writes | NOT RUN |
| Regression | Existing dashboard, CRM, login and navigation still work | NOT RUN |

## Release decision

Keep PR #27 draft. Do not merge, deploy to production, or announce the demo as customer-ready until:
- isolated preview exists and its boundaries are verified;
- the entire manual QA matrix is completed with evidence;
- any defects are fixed and CI passes on the final commit;
- owner explicitly approves release.

No customer outreach, CRM mutation, production change or preview deployment is authorized by this planning document.
