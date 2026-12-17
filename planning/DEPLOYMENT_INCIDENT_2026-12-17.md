# Deployment incident — 17 December 2026

**Severity:** Unauthorized Production deployment triggered by an accidental default-branch commit  
**Status:** Deployment completed; impact checks recorded; no rollback performed  
**Incident time:** 17 December 2026, 09:02:49–09:03:30 UTC

## What happened

While creating the public restaurant-listing research note, the GitHub create-file operation was sent without an explicit `branch` argument. GitHub therefore committed the new Markdown file to the repository's default `main` branch rather than the intended integration branch.

- Main commit: `fa2facfa111e328976203c6d24caa770e34fff24`
- Commit message: `research: refresh public restaurant listing cross-check`
- Comparison against previous main head `e780419e530ad09878576e9df5375d24af93d9bd`: exactly one changed file, the new public research Markdown note. No application source, workflow or Cloudflare configuration file changed in that commit.

Because `main` still has `.github/workflows/deploy.yml` with a `push: branches: [main]` trigger, GitHub started Production workflow run #30. It completed successfully.

- GitHub Actions run: https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50016238494
- Production deployment ID: `fba86e98-db68-48c0-87ac-4924181d65f0`
- Worker version: `227e334e-66fb-4663-9066-0f057461dae4` (version number 30)
- Cloudflare deployment creation: `2026-12-17T09:03:26Z`
- Cloudflare reported 100% traffic assigned to the new version.
- The previous Production version was `6a04114c-8a66-40ad-859e-9183004ff323` (version number 29).

This deployment was not authorized by the owner. It was caused by an operator mistake in the branch argument.

## What changed / what is verified

- The commit on `main` changed only the public prospect research Markdown file. No Worker application source, deploy workflow, migration or config file was changed by that Git commit.
- Deployment logs show `npx cf deploy --prebuilt` uploaded Worker version 30. The log said there were no updated asset files to upload.
- Cloudflare version read-back shows the Worker still has `fetch` and `scheduled` handlers; the `DB` binding still points at Production D1 UUID `dfbfb388-1e4a-454c-975f-9d66e3dc8428`; static assets still serve directly and the Worker route remains `/api/*`.
- The previous and new versions have different script etags. The exact JavaScript bundle byte-for-byte equivalence was not established in this audit; do not claim a binary-identical Worker version.
- Production D1 read-only checks after deployment confirm migration ledger entries `0001`–`0009` remain present; no migration 0010 was applied.
- The Production deployment workflow contains no D1 migration command. Read-only D1 queries after the deployment report zero rows written.
- After-deployment safety checks confirm `agents_globally_paused=true`, `outbound_globally_paused=true`, all 10 seeded agents remain disabled/paused, and no scheduler task rows are present.

## What could not be verified

- The production `/health` and homepage endpoints could not be opened from the available web/network tools. Runtime health therefore remains **unverified**, not passed.
- No end-to-end browser, Access sign-in, checkout/proposal or regression test was run after this deployment.
- The exact generated Worker bundle was not diffed against version 29.

## Containment / no further changes

- No additional Production deployment or rollback was attempted. A rollback would itself create another Production Worker version and requires separate owner authorization; no such authorization was given.
- No Production D1 write or migration was performed.
- No agent was activated, no outbound message was sent, and no customer was contacted.
- PR #30 remains Draft, open and unmerged. The integrated Preview workflow has not been dispatched.
- `main` remains unprotected and the automatic Production push trigger remains active; this incident demonstrates that the existing control is unsafe.
- The research note is a Markdown-only public-directory assessment. Its findings remain unverified source candidates and were not added to CRM source approvals or contact permissions.

## Required prevention

1. Keep PR #30 unmerged.
2. A separately approved safety change must remove the Production workflow's automatic push trigger and add the manual owner-gated Preview workflow in the same commit.
3. Configure branch protection and require the CI `quality` check.
4. Enforce an explicit branch argument in all future GitHub file writes. Before any write, re-fetch the target branch head and verify the intended branch.
5. After prevention controls are in place, obtain separate owner approval before any future Production deployment or rollback.

This is an incident record, not authorization for a rollback, Production release, PR merge, database mutation, agent activation or customer contact.

## Final follow-up verification — 17 December 2026

- Incident record is on the integration branch only. Its exact-head CI #674 completed successfully: https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50016624056
- Cloudflare deployment inventory re-read after the incident still shows deployment `fba86e98-db68-48c0-87ac-4924181d65f0` as the latest Production deployment, with version `227e334e-66fb-4663-9066-0f057461dae4` receiving 100% traffic. No later Production deployment was found in the latest five entries.
- Worker settings read-back confirms bindings are still only `ASSETS` and Production D1 binding `DB` → `dfbfb388-1e4a-454c-975f-9d66e3dc8428`. Observability is enabled. The deployment log reports the existing 15-minute scheduled trigger remains configured.
- A direct attempt to open the live Production `/health` URL and homepage through the available browser/web path returned “URL is not accessible via this tool”. The Cloudflare API execution interface cannot fetch arbitrary Worker hostnames. This is a tooling-access limitation, not evidence of a Worker HTTP failure; runtime health is **unverified**.
- The Production deployment GitHub Actions run #30 and the separate main-branch CI run #672 both completed successfully. These are build/deploy-job results, not proof of application runtime health.
- Latest main commit remains the Markdown-only research-note commit `fa2facfa111e328976203c6d24caa770e34fff24`. PR #30 remains open, Draft and unmerged. Main remains unprotected.
- Post-deployment read-only Production checks still show agent/outbound global pauses true, all ten agents disabled/paused, zero scheduler tasks and Production migration ledger rows `0001`–`0009`; all queries report zero rows written.

No rollback, additional Production deployment, D1 mutation, agent activation or customer contact was performed during this follow-up.

## Runtime observability follow-up — 17 December 2026

All checks in this section were read-only Cloudflare Observability queries using `dry: true`, filtered to Worker `autonomous-sales-hq` in the `cloudflare-workers` dataset.

- The previously observed `GET /api/proposals` HTTP 500 record was timestamped `2026-12-17T06:55:18.747Z` and targeted the separate `harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev` Preview hostname. The retrieved Worker event contains only a generic request-URL error/message; it does not expose a D1 error code or exception stack, so the underlying cause is not established. It predates the Production deployment at `2026-12-17T09:03:26.454Z` by over two hours. It is a Preview diagnostic finding, not evidence of a Production failure.
- A narrow post-deployment query window from `2026-12-17T09:03:26Z` through `2026-12-17T09:13:00Z` returned zero matching Worker event rows. Therefore no application request/health result was observed in that window; this must not be interpreted as a successful health check or as proof there was no traffic outside the captured telemetry.
- External requests to both the Worker `/health` endpoint and homepage remained inaccessible through the available web verification path. Runtime HTTP health remains **unverified**.
- The 15-minute scheduled trigger remains configured in Worker architecture. The telemetry sampled before the Production deployment showed scheduled invocations on the prior active script version; the post-deployment observation window ended before a conclusive post-deploy Cron outcome could be established.
- These telemetry queries were dry/read-only and did not persist query definitions or modify application data.

No Production, main-branch, D1, agent, scheduler, Preview deployment, or customer-facing action was taken.


## Host-attributed telemetry and post-deployment Cron verification — 17 December 2026, 09:28 UTC

This section supersedes the earlier narrow-window note that no post-deployment scheduled invocation had yet been observed. All Cloudflare Observability query runs used `dry: true`; the saved Observability Queries list remained empty after the checks.

- Review window: `2026-12-16T09:28:00Z` through `2026-12-17T09:28:00Z`.
- All **8 HTTP 500** fetch records in this service's sampled telemetry were attributed to `harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`, the older Harbour Table Preview hostname. Their latest event was `2026-12-17T06:55:18.751Z`; the other sampled events were earlier. The source log message identified `GET /api/proposals`. All 8 therefore predate Production version 30's deployment at `09:03:26.454Z` and are not Production-host 500s.
- The **95 HTTP 200** fetch records in the same window were also attributed to that Harbour Table Preview hostname.
- A separate filter for the Production Worker hostname `autonomous-sales-hq.eastwala12.workers.dev` returned **zero fetch records** in this 24-hour window. This means no Production-host HTTP request was captured in the sampled telemetry; it is neither a success nor a failure result for the live `/health` endpoint.
- A query restricted to Production version 30 (`227e334e-66fb-4663-9066-0f057461dae4`) and its scheduled handler found one post-deploy invocation at `2026-12-17T09:15:37.734Z`, cron `*/15 * * * *`, outcome `ok`. This confirms one scheduled invocation completed, not that HTTP routes or end-to-end business flows are healthy.
- Cloudflare's detected-issues summary for service `autonomous-sales-hq` reported zero active issues and zero active occurrences at the time of the check. This automated signal does not replace an HTTP health probe or application regression test.
- The telemetry checks did not read customer message bodies or contact details in the final report, and did not modify Worker configuration, Production/Preview D1, agents, scheduler rows or customer data. No saved observability queries were present after the dry-run checks.

Direct external access to the Production `/health` URL remains unavailable through the current verification path. Runtime HTTP health is still **unverified**.


## Production proposals route/schema compatibility finding — 17 December 2026, 10:35 UTC

This is a read-only source/schema comparison. It distinguishes the Production Worker from the separately named Harbour Table Preview hostname; the Worker script name alone is shared and is not sufficient to attribute a request to Production.

- Cloudflare read-back identifies Production deployment `fba86e98-db68-48c0-87ac-4924181d65f0`, version `227e334e-66fb-4663-9066-0f057461dae4` (version 30), receiving 100% of Production traffic.
- A read-only download/inspection of the active Production Worker bundle confirms its proposals list SQL contains `ORDER BY p.created_at DESC`; it does not contain the candidate's `ORDER BY p.rowid DESC` and does not reference `p.tax_evidence_ref`.
- Production D1 UUID `dfbfb388-1e4a-454c-975f-9d66e3dc8428` has migrations `0001`–`0009`. Its `proposals` table has neither `created_at` nor `tax_evidence_ref`.
- This is a confirmed deployed-code/schema mismatch: the active Production `GET /api/proposals` SQL orders by a column absent from the Production table. If an authenticated owner/admin request reaches this route, the query is expected to fail; no Production route failure is claimed as observed in the current telemetry window.
- A fresh 24-hour hostname-attributed telemetry query found the sampled `GET /api/proposals` failures on `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev` only (7 HTTP 500 and 7 status-0 records). The Production hostname filter returned zero sampled fetch records in the same window. Thus the observed failures belong to the older Preview hostname, while the Production source/schema mismatch is a separate latent issue. Status 0 is a telemetry status value, not an HTTP response code.
- PR #30 candidate code removes the absent `created_at` sort and uses `rowid`, but it selects `p.tax_evidence_ref`. That column is added by migration `0010_proposal_tax_evidence`; Production remains at migration 0009 and does not have it. Migration 0010 was verified on isolated Preview only. The candidate must not be deployed to Production without a separately authorized Production migration and deployment process.
- No Production D1 write, Production deployment/rollback, Preview deployment, agent activation, task enqueue, customer contact, or application-source change was made during this verification. The only repository change is this audit note on the existing candidate branch.

**Decision:** keep PR #30 Draft/unmerged and keep Production untouched. Preserve the corrected `rowid` query in the candidate, retain Preview-only migration scope, and resolve default-branch owner-gated workflow availability before any integrated Preview dispatch. The Production schema migration and deployment remain outside the existing Preview approval.
