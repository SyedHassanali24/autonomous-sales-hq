# Integrated Preview deployment readiness audit — 17 December 2026

## Executive status

The integrated Sales HQ candidate is code- and schema-ready for the isolated Preview path, but it is **not deployed**. The remaining release blocker is GitHub workflow availability and the unsafe current main deployment trigger, not the Preview D1 schema.

This is a read-only verification record. No Preview or Production database writes, deployments, agent activation, task enqueue, customer contact, PR merge, or main branch changes were performed.

## Exact code candidate

- Repository: SyedHassanali24/autonomous-sales-hq
- PR: https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30
- Branch: integration/sales-hq-owner-review-candidate
- Verified head: 6d351f08dbb989ba2eb1a1dd58ea720279307fdf
- PR remains Draft, open and unmerged.
- Exact-head CI: https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50028948651
- CI passed dependency installation, Worker/TypeScript type-check, all 56 test files / 341 tests, and Cloudflare build. The synthetic ten-agent test tests/syntheticAgentWalkthrough.test.ts passed as part of that run.

## Preview D1 — read-only confirmation

Target: autonomous-sales-hq-preview
UUID: 5498bec6-1d49-4ce7-89c5-f61761670ad2

Cloudflare D1 Studio read-only checks confirmed:

- Migration ledger contains exactly the expected migrations 0001 through 0010; the 0010 checksum is 6c66ece7007e3283ccb6b5cadc6769c74d69cc67.
- proposals.tax_evidence_ref exists as TEXT NOT NULL DEFAULT ''.
- All ten agent role records have enabled=0 and status='paused'.
- The tasks table has no persisted task rows.
- The active/enabled agent count is zero.
- D1 reported rowsWritten=0 for the queries.

No migration or data update was run during this audit. Do not repeat the already-completed migration or ledger reconciliation.

## Cloudflare Preview resource and Access policy — read-only confirmation

- Preview slug/name: harbour-table-demo
- Preview ID: c2125407bcb34ffc87372dca4f1154bc
- Stable URL: https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev
- Latest existing deployment: Preview #5, deployment b3bbbdeb-ecfe-40f2-b7bc-aa59272e2297, created/deployed 2026-12-16T06:42:22.618482Z.
- Its source commit is 44565cac56fd22c2099d9d579de54b7ee0fc1977; this is an older demo and **not** the integrated PR #30 candidate.
- Its deployment metadata shows APP_ENV=preview, D1 UUID 5498bec6-1d49-4ce7-89c5-f61761670ad2, and the dedicated Preview Access audience.
- The Access application matched that audience and targets the preview Worker. It has one Allow policy named 'Allow only workspace owner', with one explicit owner identity include and no exclude/require entries. This verifies policy configuration, not actual interactive sign-in or non-owner denial.

All Cloudflare checks in this section used GET/read-only operations.

## Integrated deployment workflow — blocker

Candidate branch contains .github/workflows/preview-harbour-table.yml (blob 8a9a7d6ed7fc9a499d606cf13f4654add8613dc0). Its guard is deliberately strict:

- Manual workflow_dispatch only; no push or pull-request deployment trigger.
- Requires a release reference, exact current PR #30 head SHA, and all three Preview attestations: ledger reconciled, migration 0010 applied, and Preview deploy approved.
- Runs only when both actor and triggering actor are SyedHassanali24 and the selected workflow ref is main.
- Checks PR #30 is open, unmerged, based on main, and points to the exact supplied candidate SHA before checkout.
- Verifies the deployed source SHA, Preview D1 UUID, Preview Access audience, APP_ENV=preview, and exact binding allowlist.
- Deploys only the named Preview and never applies D1 migrations.
- Probes /health and accepts only the expected preview-safe health response or a recognized Access challenge.

However, the workflow file is absent from main (read returned GitHub 404 for that path). The current main version of .github/workflows/deploy.yml still has a push: branches: [main] trigger and invokes npx cf deploy --prebuilt. The candidate branch version is manual-only, but that version is not yet on main.

Therefore the owner-gated Preview workflow cannot currently be dispatched on its required main ref. Merging a workflow-only helper change without first addressing the existing push-triggered Production workflow could trigger an unintended Production deployment. No helper PR, merge, or main change is authorized/performed here.

## Runtime health and browser QA

An unauthenticated GET /health was attempted for the existing Preview URL using the available web and container network paths. Both tools failed DNS resolution/access before receiving an HTTP response. This is an environment/tooling limitation; it does not establish that the remote Preview is down or healthy.

Still outstanding:
- Deploy the exact integrated PR #30 head to the isolated Preview through the owner-gated workflow once it is safely available on main.
- Verify the returned Preview URL and deployment identity in Cloudflare.
- Perform an owner-authenticated browser sign-in and an actual non-owner denial test.
- Run responsive, keyboard, zoom, screen-reader and network QA.
- Confirm Production Worker version, Production D1 and outbound/global pause state remain unchanged after Preview deployment.

## Decision

**Integrated Preview is not yet deployed.** Code CI, Preview schema, and owner-only Access configuration have passed read-only checks. The operational blocker is the absent owner-gated workflow on main combined with the still-active push-to-Production workflow on main.

Do not bypass this gate with a direct Cloudflare deployment API call. Do not merge PR #30, modify main, deploy Production, activate agents, enqueue live tasks, or contact customers as part of this audit.