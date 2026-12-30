# Autonomous Sales HQ — Master Roadmap

## Current verified release snapshot — 30 December 2026

This snapshot is the current release authority for this roadmap. Older dated snapshots below remain historical evidence and must not override it.

- **PR #30:** Ready for Review, open, mergeable and unmerged. Current exact PR head: `6775f862b9aafb0f325c95439ee72870cea6cb9f`; exact branch-head CI [#1513](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/52739004977) passed **82/82 test files, 701/701 tests**, with 0 dependency vulnerabilities; Worker type generation/type-check and build passed. Runtime-code checkpoint remains `a98d842cd8268781b0c4c66eb9d1c95c44a95f6b`. The latest commit is a research-document-only correction and does not alter Worker runtime code. The full 154-file integration diff still requires independent human review.
- **Latest branch-head CI [#1513](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/52739004977) PASS** on `6775f862b9aafb0f325c95439ee72870cea6cb9f`: **82/82 test files, 701/701 tests, 0 dependency vulnerabilities**, Worker type generation/type-check and build passed. Runtime code checkpoint `a98d842cd8268781b0c4c66eb9d1c95c44a95f6b` has its own exact-code CI [#1509](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/52719708172).
- **Current runtime-code candidate:** `a98d842cd8268781b0c4c66eb9d1c95c44a95f6b`. It requires positive reviewed/confirmed status alongside an authoritative evidence basis, rejects unresolved or mixed wording such as “has not classified”, “remains unclear”, “not final” and “may change”, and has adversarial regression coverage. This exact candidate has not been deployed to Preview or Production.
- **Isolated Preview:** Native Preview `harbour-table-demo`, deployment #11, ID `f6f11c8b-7032-4a02-9b07-043a665a5b29`, still runs older source `aa5721d64a281b3ac19bd461c5965cad12c80c8d`. Preview D1 has migrations 0001–0011 with exact checksums. The current code candidate is not deployed there.
- **Production:** D1 migrations 0001–0009 only; migrations 0010 and 0011 remain unapplied. No Production merge, migration or deployment was performed.
- **Safety:** all ten agents paused/disabled; both global pause flags true; zero non-paused agents, zero queued/running tasks, zero automated sources; all three SCOUT tables empty. Read-only database checks wrote zero rows. No live SCOUT collection or outbound activity is authorized.
- **Review gates:** PR #30 has **0 independent reviews, 0 inline review threads and 0 requested reviewers**. Preview upload requires a non-author human approval attached to the exact latest PR head. The connected GitHub integration cannot read classic branch protection (403); the rulesets listing is empty, so owner must verify branch protection and required checks directly in repository Settings. The Production workflow on `main` was read and is `workflow_dispatch`-only with explicit Owner approval and schema attestation; it has no push trigger. Branch-protection status itself remains unverified.
- **Release gates:** Preview deployment is a separate manual owner approval with exact SHA and migration attestations. Production deployment is a separate manual workflow requiring a merged same-repository PR at exact main HEAD, latest independent approval on the PR head, owner approval and exact Production schema/migration attestations. Workflows do not apply migrations.
- **Product/sales status:** ten role handlers are bounded deterministic workflows, not ten live autonomous AI agents. No AI provider call, automated prospect discovery, outbound messaging or customer contact is active. The Agent Office visualization and broader AI-agent feature expansion remain deferred. No first sale is verified. PKR 45,000 / 10–14 working days remain unapproved planning placeholders. AFSANA remains untouched.
---

## Historical snapshot — 24 December 2026 (superseded)

This section supersedes older progress estimates and release-state statements later in this roadmap where they conflict. Older dated sections remain historical records, not current status.

- **Progress reporting: milestone gates only; no single completion percentage is published.** Source/CI, integrated Preview, Production release and first verified sale are separate gates.
- **PR #30:** Draft, open and unmerged at exact head `25d309d9ebc9207b0b02508d328d71ba656415db`, base `main` at `96dd36458c2191614b08d48e9edf2233d5871b0b`. It contains 1,095 commits, 145 changed files, 21,250 additions and 1,023 deletions. GitHub reports mergeable, but formal reviews and inline review threads are both zero; mergeability is not approval.
- **Exact-head CI #1328 passed** on `25d309d9ebc9207b0b02508d328d71ba656415db`: 80/80 test files, 643/643 tests, 0 dependency vulnerabilities, TypeScript/Worker type generation, Worker build and D1 integration tests all passed. Run: [CI #1328](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51507510218). This head changes only the dated Sindh tax-research memo; no application source or Cloudflare resource changed in that commit.
- Latest application-code baseline remains `6108d78cc5da42969563c05923650352e46df214`; commits after it in PR #30 are release documentation only. The candidate code has not been deployed to Preview or Production.
- Safety PR #33 merged on 21 December 2026 at `5d014e24a9d9b1546c289ebb5bdaf7358ff73c42`; Production deployment on `main` is manual-only and the push trigger was removed. Classic branch protection / required PR status checks remain unverified.
- **Fresh read-only D1 audit — 24 December:** Preview ledger is `0001`–`0010` with matching checksums; migration 0011 and all three SCOUT tables are absent. Production ledger is `0001`–`0009`; Production migrations 0010/0011 and SCOUT schema are absent. All successful D1 SELECT/PRAGMA queries reported `rows_written=0`.
- **Native Cloudflare Preview:** `harbour-table-demo` (Preview ID `c2125407bcb34ffc87372dca4f1154bc`) on Worker script `autonomous-sales-hq`; stable URL `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`. Latest deployment #7 (`9e9ae101-d8e3-4e72-a88d-032299d6291f`) was created 22 December from older source `7dad6ab7e5d899e2c5a8030b77dc73d7cbd5414a` / tag `0371d6a`. Current PR #30 candidate is **not deployed**. This is a native Preview, not a separate Worker script.
- Deployment #7 read-back confirms Preview D1 UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2`, `APP_ENV=preview`, Preview Access audience and isolated rate-limit namespaces `91812001` / `91812003`. Separate Access app `e7224ed0-99dc-4da3-a88d-171a4a8a3a16` targets `preview_worker` with one Owner-only Allow policy. Actual browser Owner sign-in and non-owner denial remain NOT RUN.
- Preview D1 counts: businesses, contacts, contact permissions, discoveries, deals, proposals and tasks are zero; members is one. Production has five businesses and five contacts, zero contact permissions/discoveries/conversations/proposals/deals, five Draft services and one Draft package. Agency legal name/website are blank and `identity_verified=0`.
- Preview and Production each have **10 seeded roles, 0 enabled, 10 paused, 0 tasks**; `agents_globally_paused=true`, `outbound_globally_paused=true`, `automation_mode=assisted`. These are deterministic internal handlers/readiness checks, not ten live autonomous AI agents.
- Preview migration 0011 requires separate explicit Owner approval before any D1 write; the four-attestation candidate Preview workflow performs read-only preflight and does not apply migrations. The current candidate Preview deployment requires a separate approval. `main` still carries the older three-attestation Preview workflow; the candidate branch has the four-attestation version.
- Authenticated Owner/non-owner checks, CRM end-to-end, desktop/mobile/tablet, keyboard/focus/zoom, screen-reader and browser-network QA remain pending. Production migrations/release, merge and any agent/outbound activation require separate decisions.
- Agency legal/trading identity, tax treatment, final service scope, delivery capacity, price and payment/cancellation/support terms remain undecided. Five services are Draft; PKR 45,000 / 10–14 working days is a planning placeholder, not an approved quote.
- SRB's public register lists Notification 66/2026 dated 23 December 2026, but its text and relevance to Rule 42I were not retrievable in the check. Tax classification remains pending adviser review; no rate, election or registration treatment is selected.
- AI-agent feature expansion and the Agent Office visualization remain deferred. No live SCOUT query, agent activation, outbound message, customer contact, payment, Preview/Production migration or deployment occurred in this work. No ready-to-quote offer or first sale is verified. AFSANA remains untouched.

---

## Identity and locked decisions
- Product: Autonomous Sales HQ; repository: autonomous-sales-hq.
- Agency: Brandwala Digital Studio.
- Agency tagline: Technology that moves your business forward.
- Founder: Syed Hassan Ali, Founder & CEO.
- Autonomous Sales HQ is the internal sales-operations platform; Brandwala Digital Studio is the customer-facing agency brand.
- Tagline: Your AI-powered growth desk.
- Theme: midnight navy, slate, electric violet, cyan and restrained success green.
- Initial market: Karachi, Pakistan; first niche: independent restaurants and cafes.
- First offer hypothesis: Restaurant Digital Starter. Scope and pricing remain owner-approved.
- Default mode: Assisted. All agents disabled; global outbound pause enabled.
- AI must disclose itself and must never impersonate a human employee.

## Agent roster
| Agent | Responsibility |
|---|---|
| ORBIT | Central manager and task coordinator |
| SCOUT | Lead discovery from approved sources |
| LENS | Public business research |
| SIGNAL | Explainable 0–100 lead qualification |
| ECHO | Transparent personalized outreach drafts |
| RELAY | Inbound conversations and handover |
| CLOSER | Qualification and sales support |
| PULSE | Permission-aware follow-up task tracking |
| STUDIO | Scoped proposals and quotations |
| BEACON | Funnel and verified-revenue analytics |

One lightweight orchestrator coordinates bounded workflows; there are not ten always-on AI processes.

## Current sales journey
1. Owner configures agency identity, service scope, pricing floors, working hours and timezone.
2. Owner registers candidate data sources. New sources start under review with automation disabled.
3. Owner reviews the source terms and access method. Automated discovery is only eligible for an approved documented API with HTTPS terms and explicit automation approval.
4. SCOUT creates business records with source URL and observation timestamp once a permitted adapter exists.
5. LENS writes factual research notes; SIGNAL records explainable lead scores.
6. ECHO prepares an AI-disclosed message draft tied to an observed business need. No message is sent by the current foundation.
7. Owner reviews identity, source terms, channel permission, suppression and message before future sends.
8. RELAY handles replies and human handovers.
9. STUDIO prepares scope, exclusions, delivery assumptions and price from approved service packages.
10. Owner records the customer's accepted-scope reference. The deal remains pending payment.
11. Only the owner can record payment evidence and paid date. The API then marks the deal Won and the overview counts its revenue.
12. BEACON reports actual leads, conversion stages and owner-verified revenue; targets are never guarantees.

## Completed implementation phases
### Phase 1 — Foundation
Repository, CI, dashboard shell, Cloudflare Worker scaffold, D1 schema, scoring and permission helper.
Exit: GitHub CI install/typecheck/tests/build pass.

### Phase 2 — Identity and access
Cloudflare Access identity, D1 membership, first-owner bootstrap, RBAC, audit events and CRM/service APIs. No in-app password storage.
Exit: no Access identity gets 401; nonmembers get 403; server-side roles enforced.

### Phase 3 — CRM, services and first-sale integrity
Business CRUD, contacts, source provenance, permission evidence/withdrawal, weighted scoring, owner-reviewed source registry, service packages, accepted deal recording and owner-verified payment.
Exit: manually manage a prospect, scope an offer and count revenue only after verified payment.

### Phase 4 — Agent scheduler and task engine (dry-run)
One Cron trigger every 15 minutes UTC; per-agent Asia/Karachi default wake times; daily idempotent task creation; bounded claim leases; retry backoff; run logs; owner-only agent control; global STOP ALL/resume. Only internal dry-run tasks are executable.
Exit: one enabled test agent can create one daily dry-run task, complete it once, respect retry/lease handling, and stop globally without outbound activity.

## Remaining phases
### Phase 5 — Approved lead discovery
One data source adapter after owner review of source terms and permitted use. Begin with dry-run discovery, timestamps, provenance, quotas, deduplication and review queue.
Exit: every lead is attributable and disallowed sources are blocked.

### Phase 6 — Research and qualification
Website research, digital opportunity report, evidence review, scoring, structured customer-discovery records and contact-permission review. The CRM records meeting date/type, decision-maker status, customer-confirmed need, requested scope, timeline, budget context, explicit proposal request evidence and next step. Logging a discovery record never sends a message, creates a proposal or grants general marketing consent.
Exit: source-backed research plus an auditable, manually reviewable customer-discovery record; no assumption of intent to buy.

### Phase 7 — Conversations and permitted outreach
Inbound inbox, AI disclosure, approved templates, channel permission checks, opt-out/suppression, owner review queue, quotas and human handover.
Exit: every send requires current evidence and owner approval.

### Phase 8 — Proposals and onboarding
Owner-reviewed proposal desk. A proposal draft requires a saved discovery record where a confirmed decision-maker explicitly requested a proposal, plus an active service package linked to an active service. The draft snapshots scope, exclusions, assumptions, payment terms, delivery range, package price and a tax-treatment note. Only the owner can internally approve; approval never sends, shares or notifies a customer. Accepted scope is linked to a pending-payment deal; handover follows verified payment.
Exit: complete path from explicit customer request to owner-approved internal proposal, documented customer acceptance and pending-payment deal; no automatic sending.

### Phase 9 — Controlled first-sale pilot
Small Karachi restaurant cohort, owner-reviewed research and permitted conversations.
Exit: one real customer, accepted scope and independently verified payment. No sale date or conversion rate is guaranteed.

## Definition of first sale
A real business and decision-maker; an accepted scope with deliverables, exclusions, price and schedule; retained acceptance reference; independently verified payment; delivery owner and onboarding checklist. Only then mark the deal Won.

## Integrated owner-review candidate status — 16 December 2026 (historical snapshot)

> This section records the state as it stood on 16 December 2026. Its release and UI statements are superseded by the later dated updates in this roadmap and the current release banner in `docs/DEPLOYMENT.md`. In particular, Preview D1 migrations `0001`–`0010` were later reconciled and independently verified; the Agent Office floor/animation was subsequently deferred and is not in the current UI. At this historical validation checkpoint, PR #30 head `46fb47a7d11ecb49fce3c9f4304a73b668e49ca5` passed exact-head CI #50472753034 with 69/69 test files and 438/438 tests, typecheck and Worker build.

Draft PR #30 includes the first bounded BEACON read-only report and a separate First-Sale Readiness panel. It distinguishes legal-name presence from verified agency identity, active services/packages from drafts, confirmed customer discoveries from unqualified leads, proposals from written acceptance, and accepted projects from independently verified cleared-payment sales. The report performs reads only and does not activate agents, research externally or contact customers.

The owner-only Agency Profile form now allows an optional legal-name value to be entered exactly as it appears on official documents. It remains blank until the owner supplies it, and saving it does not set the identity-verification flag.

CRM record/event/audit writes are now consistently batched across core business, source, contact, discovery, score, inbound-conversation, service/package, agency profile, team, proposal/deal and scheduler flows. CSV import rechecks deduplication inside the batch and returns actual committed counts. Scheduler task and agent-run states are reconciled during cancellation and expired-lease recovery; scheduled and manual task inserts re-check the global pause and agent-enabled state inside the SQL statement, closing the late-enqueue race after STOP ALL.

Latest application/test head 32af2899cbcedd6a9c2e4e07417a2fdf42bacc7c passed CI #479: 31 test files / 175 tests, Worker/TypeScript type-check and Cloudflare build. Deployment/provisioning docs passed CI #480, Harbour Table gate docs passed CI #481, and Master/Agent roadmaps, first-visit field card and playbook link passed CI #482–#484. Current docs head 4a3844673c1b9a0a412eafd4d2329369782efced passed CI #484: 31 test files / 175 tests, type-check and Cloudflare build. PR #30 remains draft/unmerged.

### Still-blocked release items

- Preview D1 is missing the 0002_migration_tracking ledger row; rows 0003–0009 contain literal pending checksums even though sampled schema objects are present. The tax_evidence_ref column and 0010 ledger row are also absent. Before 0010, owner approval is required for the Preview-only reconciliation of the missing 0002 row and seven pending hashes; a separate approval is required for the 0010 ALTER/ledger entry. Integrated Preview deployment then requires a third explicit approval and the manual owner-gated workflow on main.
- Owner browser QA for Access allow/deny, functional end-to-end flows and responsive/accessibility review remain outstanding.
- Production release, production schema changes, legal identity verification, tax treatment, final offer scope/pricing/capacity/payment/cancellation/support approval remain separate owner gates.
- Ten production agent roles remain disabled, global pause remains true, outbound remains paused and automation remains assisted. The owner-requested Live Agent Office visualization is now included in draft PR #30 as a read-only UI: it shows the ten existing roles in one shared floor, with distinct colours and status refresh every five seconds. A role marker moves only when BEACON/PULSE has a persisted running role-specific task and the global pause is off; dry-run heartbeats remain stationary. This visual layer does not activate agents. Autonomous outreach remains disabled.

No production or Preview database write, customer contact, outbound message, agent activation, merge or deployment is authorized by this status note.


## First role-aware scheduler capability — 16 December 2026

Draft PR #30 now maps only the analytics role to a read-only `beacon_snapshot` task. The shared BEACON report builder is used by the Analytics endpoint and the internal task handler. All other roles remain dry-run-only until their own handlers exist. Task-type/role mismatch is rejected, global pause is checked during both enqueue and claim, and task/run completion remains claim-token guarded. No agent is enabled and no runtime data or deployment is changed by this code update.


## PULSE read-only follow-up digest — 16 December 2026

Draft PR #30 now maps the `follow_up` role to `pulse_digest`. The task reuses the existing deterministic PULSE report builder and the same SELECT-only query as the Follow-ups screen. It selects only the latest discovery per business, classifies only recorded customer-agreed follow-up dates, and stores the digest in task/run history. It creates no additional reminder row, sends no notification and contacts no customer. The role remains disabled and global pause remains on; this capability is code-only until the separate preview/release gates pass.


## CLOSER deterministic discovery digest — 16 December 2026

Draft PR #30 now maps the `sales_support` role to `closer_digest`. It reads only the latest saved discovery record per business and passes its stored facts to the deterministic `buildCloserSummary` helper. The task result records what is known, what remains unknown, and bounded next-step suggestions. It does not infer buying intent, budget or consent, does not create proposals and sends no messages. The role remains disabled and the global pause remains on.


## RELAY inbound handover digest — 16 December 2026

Draft PR #30 now maps `conversations` to `relay_handover_digest`. The task reads only the latest inbound message per open conversation, retains the exact message body verbatim, and creates a human-review handover record in task history. It does not infer intent, urgency or consent, and it sends no reply or notification. The role remains disabled; global pause remains on.


## SIGNAL saved-score consistency digest — 16 December 2026

Draft PR #30 now maps the `qualification` role to `signal_review_digest`. It reads only the latest stored lead score per business, recalculates the deterministic weighted score from its stored factors, checks priority consistency, and counts complete user-entered evidence notes. Mismatched/incomplete records are flagged for human review. It does not create a new score, change CRM priority, verify the underlying evidence, or infer buying intent or marketing permission. The role remains disabled; the global pause remains on.


## STUDIO proposal-readiness digest — 16 December 2026

Draft PR #30 now maps `proposals` to `studio_readiness_digest`. It reads only saved proposal requests from confirmed decision-makers and current active packages. It flags missing confirmed need, requested scope or proposal-request evidence, and whether an active package exists. It never chooses a package, creates a proposal/quote, approves tax treatment, or sends customer communications. The role remains disabled and global pause remains on.


## Internal role coverage — 16 December 2026

All ten seeded roles now have bounded internal-only task handlers/readiness checks in draft PR #30: BEACON, PULSE, CLOSER, RELAY, SIGNAL, STUDIO, SCOUT, LENS, ECHO and ORBIT. ORBIT currently audits the scheduler queue only; dependency-aware orchestration remains pending. All ten Production roles remain disabled; global and outbound pauses remain enabled. This is code and CI evidence only, not a Preview or Production deployment.


## SCOUT source-registry readiness check — 16 December 2026

Draft PR #30 now maps `lead_discovery` to `scout_source_readiness_digest`. This is a read-only scan of the saved source registry, distinguishing approved documented APIs with owner-reviewed HTTPS terms and quotas from manual-only, under-review and blocked sources. It does not fetch websites/APIs or discover leads. Automated discovery remains separately gated on approved sources and browser QA; the role remains disabled and the global pause remains on.


## LENS saved-source evidence audit — 16 December 2026

Draft PR #30 now maps `research` to `lens_evidence_digest`. It reads only saved source records and the latest `source_reviewed` event, then separates owner-reviewed, rejected and unverified records using the existing LENS evidence rules. Only the specific statement the owner documented may be used as supporting evidence. It does not fetch websites/APIs, refresh evidence, update scores, or contact anyone. The role remains disabled and global pause remains on.


## ECHO permission-gated internal draft digest — 16 December 2026

Draft PR #30 now maps `outreach` to `echo_draft_digest`. It selects only the latest inbound message per open conversation when the contact is linked, required channel details exist, a current evidence-backed `customer_requested_service_response` permission is granted for that exact channel, and no outbound reply already exists. The existing deterministic ECHO helper creates an internal draft scaffold with the inbound text quoted verbatim and no invented price, scope, timeline or commitment. The task does not send or queue a message. The role remains disabled and outbound pause remains on.


## ORBIT read-only scheduler queue audit — 16 December 2026

Draft PR #30 maps `manager` to `orbit_queue_audit`. It reads queued/running/failed task metadata, agent status and the global pause, then flags expired leases, incomplete claims, role/task mismatches, paused/disabled queues and failures for owner review. It does not claim, enqueue, retry, repair or cancel tasks. This is not the future ORBIT dependency orchestrator; automated hand-offs remain pending.


## Ten seeded role mappings — 16 December 2026

The integration branch now defines one fail-closed task type per seeded role, including ORBIT's read-only queue audit. All ten remain disabled in Production, global pause remains true, and outbound pause remains enabled. This is a code/CI checkpoint only. The Preview D1 ledger reconciliation, separately approved migration 0010, integrated Preview deployment and actual browser QA remain release gates.

## Current integrated and Production readiness snapshot — 17 December 2026

This section supersedes earlier dated Preview-ledger and release-gate status above where they conflict. The older phase history remains as a record of what was true when written.

### Integrated release and Preview

- Current PR #30 head at this snapshot: `9056fdb5db1017315b8b211543f51620bd2f8413`; exact-head CI #669 passed dependency installation, Worker/TypeScript type-check, unit tests and Cloudflare build.
- The isolated Preview D1 ledger contains `0001`–`0010`; all ten recorded checksums were compared with the current migration-file Git blob SHAs and match. The Preview `proposals.tax_evidence_ref` column exists as `TEXT NOT NULL DEFAULT ''`. The verification queries were read-only and wrote zero rows.
- Do not repeat Preview ledger reconciliation or migration 0010.
- The integrated PR #30 Worker has not been deployed to Preview. Its manual owner-gated workflow is on the feature branch, not `main`; the existing Preview #5 is an older build.
- `main` is unprotected and still has a Production workflow `push` trigger that runs `npx cf deploy --prebuilt`. The manual-only owner-gated Production and Preview workflows are candidate-branch changes, not yet active on `main`. A narrowly scoped safety PR should remove the push trigger and add the Preview workflow in one commit; configure branch protection with required CI check `quality` before its separately approved merge. Keep PR #30 unmerged. Branch-protection settings could not be modified through the current GitHub connection.

### Production sales readiness — aggregate-only read-only audit

- Five business records and five contact records exist; five businesses are at the `researched` stage.
- Sixteen saved source rows exist and all are `unverified`; the source registry has zero entries.
- Contact-permission records, discovery records, conversations, proposals and deals: zero.
- All ten Production agents are `enabled=0` and `status=paused`; no scheduler tasks are present.
- `agents_globally_paused=true` and `outbound_globally_paused=true`.
- Agency legal name and website are blank; `identity_verified=0`.
- Five services are Draft and none active; one service package is Draft and none active.
- These are aggregate counts and boolean states only. The Production D1 queries were read-only and reported zero rows written. No contact details or message contents were retrieved.

### Commercial exit gates

Resolve the legal/trading identity and tax treatment; define deliverables, exclusions, capacity, final price, payment/cancellation/support terms; obtain source review and evidence; conduct a respectful owner/authorized-manager discovery conversation; record any explicitly granted, channel-specific permission; and only then proceed through internal proposal, customer written acceptance and independently verified cleared payment. Do not treat draft services, unverified sources or public contact information as sales readiness.

All ten Production agents remain disabled and global/outbound pauses remain on. No customer contact, Production deployment/migration, PR merge or agent activation was performed in this snapshot. AFSANA resources remain untouched.


## Current project and release status — 17 December 2026, later update

**This section supersedes the 17 December snapshot above where commit IDs, incident status or approval gates differ. Earlier sections remain historical records, not current deployment instructions.**

### Candidate branch and verification

- PR #30 remains **open, Draft and unmerged**. The current candidate commit when this section was written is `f62ca27e6f3aff30307c7f64aa4b249e3acac75c`.
- Exact-head CI #50025191240 passed dependency installation, Worker/TypeScript type-check, unit tests and Cloudflare production build.
- New [Source Evidence Review Runbook](../planning/SOURCE_EVIDENCE_REVIEW_RUNBOOK_2026-12-17.md) documents the 16 existing source rows, distinguishes row-level factual evidence review from source-provider registry approval, identifies two CSV-import provenance records, and flags Cafe Karam Khan's branch ambiguity. The First-Sale Playbook links to this runbook.
- The owner approval checklist now contains preliminary SRB Rule 42I research with SRB references and clarifies how a valid Form S election continues across financial years until withdrawal. The ordinary 21-day window for a new election from 1 July 2026 has passed; first-time-activity timing and actual CPC/service classification require written adviser/SRB confirmation. This is a research aid, not a tax opinion. No registration or election was made.
- The Agency Profile `identity_verified` flag is an evidence-backed **Owner attestation** in the app, not third-party certification or proof of email/phone/domain ownership.
- The source-review and First-Sale Playbook linkage CI runs #50024882533 and #50024900451 passed. The later tax election clarification is included in #50025191240, which passed.

### Preview state

- Preview D1 `autonomous-sales-hq-preview` UUID `5498bec6-1d49-4ce7-89c5-f61761670ad2` has ledger migrations `0001`–`0010`; all ten checksums match current migration Git blob SHAs.
- `proposals.tax_evidence_ref` exists as `TEXT NOT NULL DEFAULT ''` in Preview.
- These checks were read-only. Do not repeat the ledger reconciliation or migration 0010.
- The integrated PR #30 Worker has **not** been deployed to Preview. The owner-gated Preview workflow exists on the candidate branch only; it is absent from `main`. Existing Harbour Table Preview #5 is an older deployment and must not be described as the integrated build.

### Production incident — unauthorized deployment

- An earlier accidental Markdown-only commit reached `main` and triggered Production workflow run #30. Cloudflare deployed Worker version 30 (`227e334e-66fb-4663-9066-0f057461dae4`) to 100% traffic at `2026-12-17T09:03:26.454Z`. The deployment was not authorized.
- The triggering Git commit changed only `planning/prospects/RESTAURANT_PUBLIC_LISTING_REFRESH_2026-12-17.md`; it did not change application source or the workflow. Worker version 30 retains the same Production D1 binding; no D1 migration command ran.
- Current read-only Production D1 checks confirm both global pauses true, ten agents disabled/paused, zero tasks and migration ledger `0001`–`0009`; no rows were written.
- Cloudflare recorded one version-30 scheduled invocation at `2026-12-17T09:15:37.734Z` with outcome `ok`. This proves that one Cron invocation completed, not that HTTP routes or business flows are healthy.
- Telemetry showed eight HTTP 500 events and 95 HTTP 200 fetch events from the older Harbour Table Preview hostname. The 500 records predate the Production deployment; their generic request-error messages do not prove a D1 exception or root cause. The separate Production-host telemetry query returned zero fetch records in that window.
- Production `/health` and homepage have not been verified. The available direct network probe failed DNS resolution before receiving an HTTP response. Runtime health remains **unverified**, not passed.
- Full record: [Deployment incident report](../planning/DEPLOYMENT_INCIDENT_2026-12-17.md).

### Current hard boundaries and next safe sequence

1. Do not merge PR #30.
2. `main` remains unprotected and its current `.github/workflows/deploy.yml` still deploys Production on `push: branches: [main]`. The manual owner-gated Production and Preview workflow changes are only on the candidate branch. No helper PR has been created; helper-PR creation/merge, branch-protection changes, PR #30 merge and any Production rollback/redeployment remain separate authorization gates.
3. Until deployment protections are established, do not push or write directly to `main`; all GitHub content writes must pass an explicit `branch` argument.
4. After separately approved safety changes are available on `main`, use the owner-gated Preview workflow with the exact reviewed PR #30 SHA and attestations. Verify Cloudflare bindings and Preview health before any Production decision.
5. Keep agents, scheduler work and outbound paused. Do not contact prospects or alter CRM source/permission records from public directory research.
6. Commercially, the Production CRM still has five researched businesses, five contacts, sixteen unverified source rows, zero registry approvals, zero permission/discovery/conversation/proposal/deal records, no active service/package, and an unverified agency identity. The next real sales milestone is owner/authorized-manager discovery and separately recorded channel permission only where explicitly granted.
7. Legal/trading identity, service-by-service tax classification, final deliverables/exclusions, delivery capacity, price/margin, payment/cancellation/support terms and owner approval remain prerequisites before any customer quote.

No additional Production or Preview deployment, D1 mutation, migration, rollback, agent activation, outbound communication or customer contact was performed during this update. AFSANA resources remain untouched.


## First-sale execution artefacts — later 17 December 2026 update

- The candidate now includes `planning/SOURCE_EVIDENCE_REVIEW_RUNBOOK_2026-12-17.md`: an owner-only review guide for all 16 existing source rows. It distinguishes claim-level evidence review from provider registry approval, identifies the two import-provenance rows, and keeps unapproved directory automation disabled.
- `planning/RESTAURANT_DIGITAL_STARTER_SCOPE_TEMPLATE.md` provides a draft internal deliverable/acceptance matrix, customer-input checklist, explicit exclusions, capacity plan, commercial decision fields and handover criteria. It contains no approved price, page count, tax rate, delivery promise or customer commitment.
- `planning/FIRST_SALE_PLAYBOOK.md` links to both the source-review runbook and the Restaurant Digital Starter scope template. The documents are internal-only and require owner review; they do not approve source rows, activate a service/package, send a quote or contact a prospect.
- These additions are on the integration branch only. They do not modify Production CRM records, Preview/Production D1, deployment configuration, agent state or customer communications.


## Permission and source-governance audit — 17 December 2026

- A focused read-only audit inspected contact creation/grants/withdrawals, source registry and row-level review, discovery recording, ECHO manual/scheduled draft paths, proposal creation/approval and agency identity attestation.
- Public contact data still defaults to `contact_permission='unknown'`; a public email, phone or website listing does not grant consent. Permission grants remain owner-only, explicit, exact-contact/channel/purpose, evidence-referenced and audited. Source-row verification remains limited to the specific owner-documented claim; provider automation requires a separately approved documented API.
- Discovery and proposal-request facts are manually recorded and are not independently authenticated by the application. Proposal drafting remains owner-only and internal-only, with confirmed decision-maker, explicit request evidence, active service/package and agency Owner-attestation gates. Proposal approval adds a separate tax evidence review.
- The audit identified that manual ECHO draft preparation did not check conversation status or whether the chosen inbound message was the latest. This was corrected in the integration branch: manual ECHO now requires an open conversation and latest inbound message, matching the scheduled digest. Exact channel/purpose permission, current grant, identity attestation, linked contact and no-existing-outbound checks remain in place. No message is sent or queued.
- Residual limitation is documented: permission evidence references are owner-entered text and are not independently authenticated; customer statements, proposal requests and agency identity are owner/workspace attestations, not third-party verification.
- Full findings: [Permission and Source Governance Audit](../planning/PERMISSION_AND_SOURCE_GOVERNANCE_AUDIT_2026-12-17.md). Regression coverage: `tests/echoManualDraftSafety.test.ts`.
- This is code and documentation on the candidate branch only. No live source/permission/discovery/proposal record, scheduler task, Preview/Production D1, agent, customer communication or deployment was changed.


### ECHO consistency fix — exact CI verification

- The manual draft endpoint now requires an open conversation and the latest inbound message, matching the scheduled ECHO digest.
- Regression assertions in `tests/echoManualDraftSafety.test.ts` cover open status, latest-inbound ordering, exact-channel active permission and read-only/no-send behavior.
- Code/test commit under verification: `513388db7af09bed9df9b12d3508eea0a1fcb686`.
- Corrected exact-head CI [#50027038615](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50027038615) passed dependency installation, Worker/TypeScript type-check, unit tests and Cloudflare production build. An earlier test run failed only because the regression test asserted a non-existent literal response fragment; the assertion was corrected and the rerun passed.
- No messages, CRM records, permissions, Preview or Production resources were changed.


## Current integrated application and release status — 19 December 2026

This is the newest roadmap status. Earlier dated snapshots remain history and are superseded where they conflict with the points below.

### Application candidate and verification

- PR #30 remains open, Draft and unmerged. Current PR head: `534d2793c2081d3f05f8a2d7859c7f275991712c`.
- Exact latest application/test commit: `534d2793c2081d3f05f8a2d7859c7f275991712c`.
- Exact-head CI [#50464304706](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50464304706) passed: **65/65 test files, 406/406 tests**, TypeScript/type generation and Worker build. The existing 43 Worker HTTP/D1 integration tests also remain green.
- Latest regression coverage verifies concurrent payment verification creates exactly one Won sale/event/audit, concurrent proposal approval creates exactly one internal approval/event/audit, analytics/BEACON verified-revenue rules, task-monitor payload redaction, scheduler/agent-configuration role redaction, proposal-readiness read-only behavior, and actual Worker `scheduled()` execution/recovery on isolated local D1. Lease tests include repeated simulated process crashes across three claims, bounded +5/+10-minute retry backoff, terminal retry exhaustion, a missing/NULL lease, the still-live lease boundary and accurate retry-versus-exhausted run summaries. Scheduler execution tests complete two role-specific tasks and then all ten role-mapped internal handlers across five local scheduler ticks, with matching successful run histories and no additional messages, deals, events or audit rows.
- Ten seeded agent roles have bounded internal task handlers/readiness checks only. This is not a completed autonomous agent engine: ORBIT dependency orchestration, external SCOUT/LENS provider-backed research, automatic SIGNAL rescoring, ECHO sending and customer-contact automation remain gated/not enabled.

### Release safety and Preview status

- PR #32 merged on 18 December 2026, so the manual owner-gated integrated Preview workflow is now available on `main`. No integrated PR #30 Preview deployment has yet been performed.
- PR #33 is the replacement current-main Production-safety PR: Draft, open, unmerged and reported clean. It removes the automatic Production deploy-on-push trigger in its proposed workflow and adds read-only schema/ledger preflight checks. Do not treat the proposal as active until it is approved and merged.
- Current `main` remains `9aafbecafe9c7706754119d8029ae7785af1162a`, `protected=false`. Its actual Production workflow still deploys on `push: branches: [main]`. Branch protection is not configured. This is a material release blocker.
- No integrated Preview deployment, Production deployment, remote D1 mutation/migration, agent activation or customer outreach occurred during this work.

### Real first-sale readiness — distinct from engineering test completion

The latest documented read-only Production sales snapshot is from 17 December 2026, not a fresh database check today. That snapshot reported five researched businesses and five contacts; sixteen unverified source rows and no approved source registry; no permission, discovery, conversation, proposal or deal records; no active published service/package; and agency identity still unverified.

Before a real quote or first-sale pilot, the owner must complete identity/legal-detail verification, tax classification advice for the actual service mix, exact scope/exclusions/capacity/pricing/payment/cancellation/support decisions and owner approval of the service/package. Then a real customer discovery conversation must take place, customer-confirmed needs and explicit proposal request evidence must be recorded, and any follow-up permission must be specific to channel/purpose. Current proposals are internal-only; approving a proposal does not send or deliver it to a customer. Customer acceptance and independently verified cleared payment remain separate later milestones.

The 406 passing tests demonstrate code-path verification, not that the product is deployed, prospects have been contacted, customers have requested proposals, a sale has occurred, or agents are operational.


## Candidate CI and main-branch synchronization — 19 December 2026

- PR #30 remains **open, Draft and unmerged**. Its current head is `36e7165d7e1aec151b8190a336e935aaa657c44d`.
- Exact-head CI [#50465330473](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50465330473) passed on that exact commit: dependency installation, TypeScript/Worker type generation, Worker build, **65/65 test files and 406/406 tests**.
- The three candidate workflows (`.github/workflows/ci.yml`, `deploy.yml`, and `preview-harbour-table.yml`) now use `actions/checkout@v7` and `actions/setup-node@v7`. The project Node toolchain remains pinned to `22.23.0`. The exact-head CI log confirms both updated actions ran successfully and contains no Node 20 deprecation warning.
- The candidate branch was synchronized with current `main` (`9aafbecafe9c7706754119d8029ae7785af1162a`) using merge commit `36e7165d7e1aec151b8190a336e935aaa657c44d`. This resolved the add/add conflict on the integrated Preview workflow while retaining the candidate's current action versions. GitHub now reports PR #30 `mergeable=true`, `mergeable_state=clean`; branch comparison is 586 commits ahead and zero behind. The `main` branch was not changed.
- PR #33 remains open, Draft, unmerged and clean. Its exact-head CI [#50452825244](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50452825244) passed its workflow-safety checks. It is not active on `main` until separately approved and merged.
- These are candidate-branch/CI improvements only. No PR was merged, no Preview or Production deployment was run, no remote D1 write or migration occurred, agents and outbound remain disabled/paused, and no prospect/customer was contacted. The default `main` branch remains unprotected and its current Production workflow still has a push-to-main trigger; this remains a release blocker. The 17 December Production sales-readiness snapshot is historical and was not freshly re-audited here. AFSANA resources remain untouched.


## Final candidate verification refresh — 19 December 2026

- Latest PR #30 candidate head before this roadmap-only update: `35ab0d83786c87c2a9d917e8911589952d7dd37c`. PR #30 remained open, Draft and unmerged; GitHub reported `mergeable=true`, `mergeable_state=clean`.
- Exact-head CI [#50466486404](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50466486404) passed **66/66 test files and 408/408 tests**, including Worker HTTP/D1 integration tests. TypeScript/Worker type generation and Worker build passed. Both `actions/checkout@v7` and `actions/setup-node@v7` ran successfully; project runtime remains Node `22.23.0`.
- Added `tests/workflowRuntimeVersion.test.ts` to prevent the three CI/Production/Preview workflows from silently reverting to old GitHub Action majors or diverging from the pinned Node version.
- Production and Preview D1 release preflight now checks Cloudflare D1 metadata `rows_written == 0` for both the migration-ledger SELECT and schema-column SELECT. Regression tests require two zero-write assertions in each workflow. These are code/CI checks only; no Cloudflare D1 query or write was run in this refresh.
- PR #33 remains open, Draft, unmerged and clean. It removes automatic Production push deployment when separately approved/merged, but its `deploy.yml` overlaps PR #30's more complete exact-merged-PR/source-commit workflow. Merge order must be deliberate: make `main` safe first, then synchronize PR #30 from updated `main`, rerun exact-head CI and reconcile the workflow version before considering any later release.
- Latest direct repository read still reports `main` at `9aafbecafe9c7706754119d8029ae7785af1162a`, `protected=false`, `protection.enabled=false`, no required status checks, and no repository rulesets. Its actual Production workflow still has `push: branches: [main]`. The connected GitHub integration cannot read or change branch-protection settings (403); no settings were changed.
- No PR merge, Preview/Production deploy, D1 write/migration, agent activation or customer contact occurred. AFSANA resources remain untouched. First-sale readiness remains separate from passing software tests; the last documented Production sales audit remains 17 December 2026, not a fresh database query.

## Exact-head release review refresh — 19 December 2026

### Latest exact verification

- PR #30 is open, Draft and unmerged at head `4ff036952469d7a0cbfebbbc13c7cb0e65a330c1`. GitHub currently reports `mergeable=true` and `mergeable_state=clean`.
- Exact-head CI [#50466692178](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50466692178) completed successfully on that exact head. The job log confirms **66/66 test files and 408/408 tests passed**. Worker TypeScript/binding type-check, Worker build and dependency installation passed. The workflow ran `actions/checkout@v7` and `actions/setup-node@v7`; the project Node version remains pinned to `22.23.0`.
- PR #33 remains open, Draft and unmerged at `3b6b1ab6b2fef06c0a2b851cbf0ecd83757fc4d1`. GitHub reports it clean/mergeable; its exact-head CI [#50452825244](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50452825244) passed.
- Current `main` remains `9aafbecafe9c7706754119d8029ae7785af1162a`, with `protected=false` and `protection.enabled=false`. Its actual `.github/workflows/deploy.yml` still has `push: branches: [main]`; PR #33 has not been merged, so its proposed manual-only Production gate is not active.
- The candidate PR #30 Production workflow is already manual-only and more restrictive: it checks the owner actor, explicit attestations, the exact merged PR number and merge commit SHA, checks out that exact SHA, and performs read-only D1 ledger/schema checks before dry-run/deploy.
- **Merge ordering remains a required reconciliation step.** PR #33 and PR #30 both change `.github/workflows/deploy.yml`. Their independent pre-merge `mergeable=clean` reports do not guarantee a clean sequential merge. Safest sequence: owner-reviewed PR #33 first to remove the active push-to-Production trigger; then synchronize PR #30 from the resulting `main`, preserve PR #30's stricter exact-merged-PR/source-SHA checks, and rerun CI on the new exact head before any later release decision.
- **Production schema is a separate gate.** The latest documented read-only Production ledger snapshot (17 December 2026) had migrations `0001`–`0009`. Candidate Production deployment requires exact ledger `0001`–`0010` and `proposals.tax_evidence_ref TEXT NOT NULL DEFAULT ''`. Migration 0010 was authorized/applied only for Preview in the existing record; it has not been authorized or applied to Production. Therefore the candidate Production preflight should fail closed until Production migration approval and a separate verified schema-change operation.
- PR #30's exact CI success verifies code paths and build output only; it does not prove an integrated Preview deployment, authenticated browser QA, Production health, live customer discovery or a first sale.
- No PR was merged, Preview/Production workflow dispatched, Cloudflare deployment performed, remote D1 query/write/migration run, agent activated, task enqueued on a live environment, or customer/prospect contacted during this refresh. `main` and AFSANA resources remain unchanged.

## Candidate UI scope correction and exact-head verification — 19 December 2026

- PR #30 exact head: `416bb172f02cfc5a63e3251c4f4355d2f4fb5c26`; open, Draft, unmerged and GitHub reports `mergeable=true`, `mergeable_state=clean`.
- Exact-head CI [#50467160873](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50467160873) passed. The job log confirms **66/66 test files and 408/408 tests passed**, including Worker HTTP/D1 integration coverage; Worker TypeScript/binding generation and build also passed. `actions/checkout@v7` and `actions/setup-node@v7` ran successfully with Node `22.23.0`.
- The earlier animated office/floor concept is explicitly **deferred**. The current dashboard does not render an office floor, dedicated desks, central table or moving markers. AI Agents currently displays real scheduler controls, role-based schedule cards and persisted task history only. Its five-second read-only refresh remains because it updates those actual status panels.
- Removed the unused `officeUpdatedAt` state/setters from `src/client/App.tsx` and orphaned `.office-route-layer` / `.office-motion-track` CSS from `src/client/styles.css`. Updated `docs/LIVE_AGENT_OFFICE_VISUALIZATION.md` to describe deferred scope, not a shipped feature. The existing regression test continues to assert the Agent Office component is not mounted.
- PR #33 remains open, Draft and unmerged at `3b6b1ab6b2fef06c0a2b851cbf0ecd83757fc4d1`; exact-head CI [#50452825244](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50452825244) passed. No PR reviews or inline review threads were returned for PR #30 in this review refresh.
- Current `main` remains `9aafbecafe9c7706754119d8029ae7785af1162a`, `protected=false`, with no required status checks. Its actual `deploy.yml` still contains a push-to-main Production trigger. PR #33's proposed removal is not active until approved and merged.
- PR #30 and PR #33 both change `.github/workflows/deploy.yml`; do not merge in an arbitrary order. Review/merge the Production-safety change first, then sync PR #30 from updated `main`, preserve PR #30's stricter exact merged-PR/source-commit release verification, and rerun exact-head CI.
- The Production D1 schema remains a separate approval gate: the latest documented Production ledger snapshot is 0001–0009, while the candidate Production release preflight requires 0001–0010 and `proposals.tax_evidence_ref TEXT NOT NULL DEFAULT ''`. Migration 0010 was Preview-only in the existing approvals; no Production migration is authorized by this refresh.
- No PR merge, Preview/Production deploy, remote D1 query/write/migration, branch-protection change, agent activation, live task enqueue, customer contact or AFSANA resource change occurred.

## Access authentication hardening and API-edge release note — 19 December 2026

### Exact candidate verification

- Latest application/security candidate code head: `fbbf1c392b171b02aaa5077d0c8707277141c9c6`. Exact-head CI [#50472567193](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50472567193) passed: **69/69 test files and 438/438 tests**, TypeScript/Worker binding generation and Worker build; GitHub Actions used `checkout@v7` / `setup-node@v7` with Node `22.23.0`. This includes Production exact-binding read-back gates, Access `sub` fallback tests, and static asset cache-policy tests.

- Access JWT verification now rejects tokens larger than 16 KiB before parsing or fetching JWKS. The configured issuer must be an HTTPS root URL without credentials, query or fragment; audience must be nonblank and at most 1024 characters. New regression coverage confirms invalid issuer/audience/oversized token inputs are rejected before any JWKS fetch.
- JWK validation now accepts only RSA signing keys, rejects invalid optional `alg`, `use`, and `key_ops` metadata and non-object JWKS entries, and treats malformed signature encoding / invalid key material as an invalid token instead of throwing. Tests cover encryption-purpose keys, malformed JWK metadata and signature encoding.
- JWKS retrieval is now bounded: a five-second `AbortSignal.timeout`, a 64 KiB streaming response ceiling (also checks a declared Content-Length), and a maximum of 32 key entries. Oversized, malformed, empty or unavailable responses fail closed and are not cached. Regression tests cover over-limit declared and streamed bodies, excess keys, timeout-signal propagation, and unavailable/malformed endpoints. These checks run in CI and local Worker integration tests; a Preview browser/network check is still pending. Concurrent cold-cache requests for the same issuer now share one in-flight JWKS fetch; separate issuers retain independent in-flight refreshes. A regression test launches eight concurrent JWT verifications and asserts exactly one JWKS fetch.
- The Worker now attaches a restrictive Content Security Policy: same-origin scripts, forms and connections; no `unsafe-eval`, plug-in objects or frames; inline styles are allowed for one existing React style attribute. Existing security headers remain. Authenticated Preview browser QA is still required to catch any CSP compatibility issue before public release.
- The shared security-header wrapper previously forced `Cache-Control: no-store` on every response, including fingerprinted static JS/CSS/images. It now keeps API responses and the HTML app shell `no-store` while preserving the `ASSETS` response cache policy for non-HTML static files. Regression tests cover JavaScript, CSS, SVG and WebP cache headers; actual browser/edge cache behaviour still requires Preview QA.
- These checks harden the application verifier; they do not replace Cloudflare Access edge policy or guarantee a particular account's deployed Access configuration.

### API abuse controls and bounded limits

- The Worker keeps its 65,536-byte streaming JSON-body ceiling and same-origin validation for authenticated state-changing requests.
- Cloudflare-native Rate Limiting bindings now provide separate Preview/Production namespaces: edge budget **120 requests/minute per IP per Cloudflare location**, and verified-member budget **300 requests/minute per Access identity per Cloudflare location**. Preview namespaces are `91812001` / `91812003`; Production namespaces are `91812002` / `91812004` respectively.
- The shared-IP budget runs only for public `/health` and failed/missing/invalid Access identity attempts. Valid workspace users are not throttled by their office/NAT shared IP; they use the signed Access `user_uuid` custom claim or standard `sub` subject claim; an opaque SHA-256 digest of normalized email is used only if neither stable ID is available. An overlong custom `user_uuid` falls back to `sub`, and no raw email is stored in the limiter key.
- A read-only account listing/settings check found the four selected namespace IDs not currently configured on any of the three Worker scripts returned by the account API (`afsana-hassan-preview-proxy`, `afsana-perfumes11`, `autonomous-sales-hq`). This was a read-only check only; it does not reserve namespace IDs against later use by other services.
- Cloudflare Worker Rate Limiting counters are approximate and per-location/eventually consistent; configured limits may be exceeded while counters synchronize. They are not strict global limits. A strict global counter would require Durable Objects, intentionally not added here. A missing binding is tolerated only in local/test environments when `APP_ENV` is unset; configured limiter errors or malformed responses fail closed, and a missing binding in Preview/Production blocks the request. The owner-gated Preview workflow verifies the deployed binding types, names, namespaces and budgets before accepting a Preview deployment. Cloudflare does not show binding counters in the dashboard; 429 responses can be monitored through Worker logs/observability.
- The manual Production workflow now validates Preview/Production namespace separation and both budgets from source before its dry run. After a separately approved Production deployment, it reads Worker settings back via the Cloudflare API and verifies Production D1, `APP_ENV`, Access audience and both exact Production rate-limit bindings. This is workflow code only; it has not been dispatched.
- All these changes are candidate-branch source only until a separately approved Preview deployment. The live Worker/Production remains unchanged; this work did not change any Cloudflare binding, WAF policy or deployed environment.

### Reproducible dependency and supply-chain baseline — 19 December 2026

- A committed npm lockfile v3 now pins the complete dependency graph. The manifest uses Vitest `^5.1.2`; the lock currently resolves Vitest `5.1.2`, compatible with Vite 8 and Node 22.23.
- CI, Preview and manual Production deployment workflows use `npm ci --no-audit --no-fund`, then `npm audit --audit-level=high`. The audit includes development/test dependencies as well as runtime dependencies.
- Candidate head `2675d53c2679eb702d5387263d28c5b111093907` passed exact-head CI [#50476829449](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50476829449): 69/69 test files, 443/443 tests, Worker TypeScript/binding generation and build; npm audit reported 0 vulnerabilities. The run uses the four-worker test cap and had no EPIPE.
- Added a static regression test to ensure the package manifest, lockfile version and pinned Vitest version stay aligned, and all three workflows keep the locked install and audit steps. Added a separate assertion that the Vitest worker cap stays at four. A prior full suite had an undici/MSW EPIPE on one local D1 integration check under default high parallelism; the bounded run passed all 443 tests.
- The first attempt of this exact SHA had one local Worker HTTP/D1 integration test terminate with an undici/MSW `EPIPE`. The same commit passed on rerun; retain this as a transient transport event to monitor, not a code/test pass for the first attempt.
- This is source/CI hardening only. No Preview/Production deployment, database write/migration, agent activation, customer outreach or AFSANA change was performed.

### Release gates rechecked

- PR #30 remains Draft, open and unmerged; PR #33 remains Draft, open and unmerged. GitHub reports both mergeable/clean.
- Current `main` remains `9aafbecafe9c7706754119d8029ae7785af1162a`, `protected=false`, with no required status checks. Its actual Production workflow still has a `push: branches: [main]` trigger.
- PR #33's manual-only Production workflow change is not active until separately reviewed and merged. Because PR #30 and #33 both change `.github/workflows/deploy.yml`, the safety PR must be reviewed first, then PR #30 synced from updated main and exact-head CI rerun.
- Production migration 0010 is not included in the existing Preview-only authorization. No Production database migration is approved or performed.
- No PR merge, Preview/Production deployment, remote D1 query/write/migration, Cloudflare edge policy mutation, agent activation, live task execution, customer outreach or AFSANA change occurred during this hardening.


## Latest Access identity and sales lifecycle integrity — 19 December 2026

- Candidate head `0466f68a559ac8140ccb5f397d2033e5b4d24d5f` passed exact-head CI [#50479645219](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50479645219): **69/69 test files and 450/450 tests passed**, dependency installation, high/critical npm audit, TypeScript/Worker binding generation and Worker build. The audit reported **0 vulnerabilities**.
- Access JWT optional `name`, `user_uuid` and `sub` claims are treated as untrusted runtime values. The verifier accepts only trimmed nonblank `name` strings up to 80 characters and stable IDs up to 128 characters. Owner bootstrap also caps the email-local-part display-name fallback at 80 characters. Regression tests cover malformed/object claims, oversized values and the real HTTP/D1 bootstrap path.
- Proposal approvals now have real concurrent Worker/D1 coverage: simultaneous owner approvals return one success and one conflict; exactly one internally approved proposal, approval event and audit row are committed. Both safe conflict outcomes (`PROPOSAL_NOT_DRAFT` and `PROPOSAL_APPROVAL_RACE`) are accepted by the regression.
- Package price creation and update use `Number.isSafeInteger`; unsafe numeric values are rejected before writing. Approved proposal amounts and persisted deal amounts are checked again before acceptance/payment verification.
- Proposal draft creation rechecks the exact package price and currency read during preflight in the final conditional SQL insert. A price/currency change between the initial read and insert cannot silently alter the quoted snapshot.
- Payment verification's conditional state update now also matches the exact `value_minor` and currency loaded for the deal, preventing audit metadata and Won state from reflecting a stale amount snapshot.
- Worker HTTP/D1 regressions verify unsafe package-price create/update are rejected, unsafe persisted proposal amounts cannot create a deal, unsafe stored deal amounts cannot be marked Won, and the pre-existing concurrent payment verification and acceptance paths still remain covered. All three new business-integrity checks passed in CI.
- Existing JWKS protections remain covered: same-issuer concurrent request coalescing, independent in-flight fetches across issuers, retry after transient 503, five-second timeout signal, 64 KiB response ceiling and 32-key cap.
- The exact-head run log confirms `npm ci`, zero-vulnerability audit, Worker type/binding generation, Worker build and the full 450-test suite all passed. No EPIPE occurred in this run.
- PR #30 remains Draft, open and unmerged. No Preview/Production deployment, D1 read/write/migration, branch-protection update, agent activation, task enqueue, customer contact or AFSANA change occurred.

## Latest legacy-deal acceptance guard — 20 December 2026

- Candidate head `4fffb328b447c815ff9ca4808091035bf701abfb` passed exact-head CI [#50541546582](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50541546582): **69/69 test files and 451/451 tests passed**. Dependency installation, high/critical npm audit, Worker TypeScript/binding generation and Worker build also passed.
- Customer proposal acceptance now rejects creation if **any** existing deal already references the proposal, including legacy deals with status `open`. The prior guard only considered `pending_payment` and `won`, which could miss a legacy open deal.
- Added a Worker/D1 HTTP regression: a proposal already referenced by a legacy open deal returns 409; the existing deal remains unchanged; no second deal, acceptance event or audit row is created.
- Updated the static pipeline source assertion to enforce the broader proposal-id guard. Replaced a date-sensitive test fixture with a stable far-future date (`2099-12-31`) so the invalid-future-date assertion is deterministic.
- CI reported all **451 tests passing**; no EPIPE occurred in this run. This is a verified test result, not proof that transient local D1 transport flakes are permanently impossible.
- PR #30 remains Draft/open/unmerged. No Preview or Production deployment, remote D1 read/write/migration, agent activation, customer outreach or AFSANA change occurred.


## Current release update — 22 December 2026: SCOUT history and Preview migration 0011 gate

- SCOUT Owner/Admin Research Run History is implemented on the integration branch. Exact prior application-head CI #1209 passed 79/79 test files and 573/573 tests, including run-history role/read-only checks and rejected-candidate import rejection.
- Historical Preview deployment #12 used source commit `0371d6a0dc8094ec3f6fe4dea95b1557c28e372a`. The previously recorded Stable URL `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev` is historical only; the fresh 23 December Cloudflare inventory found no dedicated integrated Preview Worker. Owner-authenticated browser QA remains uncompleted.
- PR #30 adds migration 0011 for SCOUT adapter metadata, run/candidate tables, quota table and indexes. Its exact current artifact SHA is `1a174c660442a9e1d306ff9499dc38cce0fc45c5`. Last verified Preview D1 ledger is still 0001–0010; migration 0011 is not applied/verified.
- Candidate Preview workflow now requires a fourth Owner attestation, `preview_migration_0011_applied`, and read-only validates its checksum and schema. The workflow also preserves the latest five Preview-safety commits from main. Main itself still has the older three-attestation workflow until a separately approved PR merge.
- Migration 0011 runbook is prepared only; no D1 write, schema mutation, deploy or merge was performed. Its execution needs separate Preview-only Owner approval.
- Exact latest head `e20e6b37fd73fb8276bd6d7aba3f7cad012ce91c` passed CI #51032671920: 79/79 test files, 573/573 tests, dependency audit 0 vulnerabilities, TypeScript/Worker checks and Cloudflare build. This validates the Preview and Production migration 0011 workflow gates and runbook updates, not a Preview or Production D1 migration or deployment.
- Global agent and outbound pauses remain on. No external provider query, customer contact, agent activation, Production migration/deploy or first sale occurred.


## Production migration gate update — 22 December 2026

The candidate Production deployment workflow now separately requires false-by-default Owner attestations for migration 0010 and migration 0011, as well as Production schema verification and Owner release approval. Before any deployment it performs six read-only D1 checks for the full 0001–0011 ledger, the tax-evidence column, both SCOUT adapter columns, the three SCOUT tables, all 42 required SCOUT table columns and four indexes.

Production D1 remains at migrations 0001–0009. Neither migration 0010 nor migration 0011 has been applied or approved on Production. The workflow change is still on PR #30, not active on main until a separate PR review/merge. It applies no migrations.

Prepared-only runbook: docs/PRODUCTION_MIGRATION_0010_0011_OWNER_APPROVAL_RUNBOOK.md. The runbook explicitly separates the two schema approvals and requires exact migration artifact SHA checks before any future operation.


- Production migration 0010/0011 runbook prepared and committed at the verified head; it is expressly unapproved and unexecuted. Production D1 remains 0001–0009.
