# Autonomous Sales HQ — Release Status

**Verified:** 1 January 2027 (Asia/Karachi)  
**Repository:** `SyedHassanali24/autonomous-sales-hq`  
**Release candidate:** PR [#30](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30)  
**Branch:** `integration/sales-hq-owner-review-candidate` → `main`

This is a dated status record. It supersedes older candidate SHA, CI and PR-draft statements in earlier roadmap snapshots where they conflict. Historical deployment records remain historical and do not establish that the current candidate is deployed.

## Current source and CI

- PR #30 is **open, Ready for Review, mergeable and unmerged**.
- Latest application-source head: `eded14076188791639aa109861a93a5a637cd682`. The current PR head `568e43cf1c57358372ff8b557d84c642868342c7` is a documentation-only release-status reconciliation; application source, workflows, dependencies, migrations and test logic are unchanged.
- Scope: **162 changed files** (verified from GitHub PR metadata and compare endpoint).
- Exact-current-head CI [#1568](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/53098864916) for PR head `568e43cf1c57358372ff8b557d84c642868342c7` completed successfully on 1 January 2027:
  - 84/84 test files passed.
  - 718/718 tests passed.
  - Dependency audit reported zero high/critical vulnerabilities.
  - Cloudflare Worker type generation and TypeScript type-check passed.
  - Worker build for D1 integration tests passed.
  - Every step in the quality job completed successfully.
- The tested source includes STOP ALL/scheduler race coverage, SCOUT source-revocation-before-fetch coverage and public-hostname/public-intake validation regressions.
- CI #1568 is exact-head verification for the current PR head stated above. It covers 84/84 test files, 718/718 tests, zero high/critical dependency vulnerabilities, Worker type generation/type-check and build. The final PR-head change is documentation-only and does not change application behavior.

## Fresh live safety recheck — 1 January 2027

Read-only checks were repeated against both Cloudflare D1 environments after CI #1568 passed.

- **Preview D1:** migrations 0001–0011 are applied; all 10 agent roles are disabled (`enabled=0`) and paused; `agents_globally_paused=true`, `outbound_globally_paused=true`, and `automation_mode="assisted"`. The database contains one already-succeeded task and one already-succeeded agent run; no queued or running task/run was present.
- **Production D1:** migrations 0001–0009 are applied; migrations 0010/0011 remain unapplied. All 10 agent roles are disabled and paused; the same two global pauses are true and automation mode is assisted. Task and agent-run tables are empty.
- Both read-only snapshots reported zero written rows. No data or runtime setting was changed.

This is a safety-state snapshot only. It does not certify the current candidate as deployed or complete browser QA.

## Current PR head after status refresh

The current PR head at the time this record was refreshed is `568e43cf1c57358372ff8b557d84c642868342c7`. The current-head documentation reconciliation does not change application source, workflows, dependencies, migrations or test logic.

## Independent review and branch governance

- PR #30 currently has **zero submitted independent reviews** and no requested reviewers.
- The repository's `main` branch API readback reports `protected=false`, `protection.enabled=false`, and required status-check enforcement off with no required contexts/checks.
- The repository rulesets API returned an empty list.
- CI is green but is not enforced as a merge prerequisite by branch protection. Configure and independently verify branch protection / required checks in GitHub repository Settings before merge. The connected GitHub integration cannot change the administration-only protection setting.
- The PR is mergeable according to GitHub metadata; mergeability is not review approval.

## Deployment and live environment

- The current PR #30 source has **not** been deployed to the integrated Harbour Table Preview.
- Earlier Harbour Table Preview deployments used older source commits and must not be used as QA evidence for this current candidate.
- The candidate Preview workflow is manual and Owner-gated. It pins the exact open PR head, checks independent human approval, and requires separate Owner attestations for the schema/migration and Preview deployment gates. It performs preflight checks; it does not apply migrations itself.
- Latest read-only safety snapshot (1 January 2027): Preview D1 migration ledger 0001–0011; Production D1 migration ledger 0001–0009. Production migrations 0010/0011 remain unapplied. All ten agent roles remain disabled/paused in both environments, and both global scheduler/outbound pauses remain true. Preview has one previously succeeded task/run only; Production task and agent-run tables are empty.
- Production deployment is separate, manual-only and Owner-gated. Production migration, PR merge and Production deploy are distinct actions requiring separate approval.

## Required steps to release this candidate

1. Obtain an independent human review of the **exact latest PR head**; address any findings.
2. Configure and verify `main` branch protection and required CI checks in repository Settings.
3. Run exact-head CI after every source change; any new head must have its own successful verification.
4. Approve and execute the isolated Preview workflow separately, using its exact-head and schema/migration attestations.
5. Complete Owner sign-in, non-Owner denial, desktop/tablet/mobile, direct-route authorization, keyboard/focus/zoom, accessibility, browser-network and post-QA Preview D1 checks against the exact deployed SHA.
6. Resolve review/QA findings, then obtain a separate explicit merge decision.
7. Treat Production schema migration, merge and Production deployment as separate approved gates.
8. Complete commercial readiness: verified agency/legal identity, tax treatment, final service scope and pricing, delivery capacity, customer permissions and a documented pilot.

## Product capability boundaries

The current release candidate is an internal sales-operations foundation, not a fully autonomous sales organization. Ten bounded internal task handlers/readiness checks do not equal ten live autonomous AI agents. Client Journey Studio is an Owner/Admin-only browser-memory prototype. Public-enquiry validation is a pure helper, not a public endpoint or persisted CRM flow. SCOUT can use only its tightly bounded, approved adapter and keeps candidates separate/unverified until Owner review. No autonomous customer messaging is enabled.

## Safety record

No merge, current-candidate Preview deployment, Production deployment, migration, agent activation, live SCOUT collection, CRM import, provider spend, email/WhatsApp send or customer outreach was performed as part of this status refresh. Keep all agent and outbound pause controls enabled until the relevant approvals and QA are complete.

## Links

- [PR #30](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30)
- [Exact-current-head CI #1568](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/53098864916)
- [Preview Owner Access QA checklist](PREVIEW_OWNER_ACCESS_QA_CHECKLIST.md)
- [Production migration approval runbook](PRODUCTION_MIGRATION_0010_0011_OWNER_APPROVAL_RUNBOOK.md)
