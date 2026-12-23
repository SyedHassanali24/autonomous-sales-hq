# Agent Capability Delivery Roadmap

## Current verified release snapshot — 23 December 2026

This section supersedes older progress estimates and release-state statements later in this roadmap where they conflict. Older dated sections remain historical records, not current status.

- **Progress reporting: milestone gates only; no single completion percentage is published.** Source/CI, dedicated Preview deployment, Production release and first verified sale are separate gates.
- PR #30 is Draft/open/unmerged. Exact current head `c82c670fe32ee46c044950fc7ce23e533581ecfc` passed exact-head CI [#1310](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51287350814): **79/79 test files and 621/621 tests**, zero high/critical dependency findings, TypeScript/Worker checks, Cloudflare build and D1 integration tests. This validates source/CI only; it does not mean this candidate is deployed.
- Safety PR #33 merged on 21 December 2026, removing push-triggered Production deployment from `main`. Production deploy is manual-only and owner-gated on main. GitHub still reports `main` as unprotected; required PR/CI branch protection is outstanding.
- Fresh read-only Cloudflare D1 audit on 23 December: Preview has migrations **0001–0010** with matching checksums; migration 0011 and all three SCOUT tables are absent. Production has migrations **0001–0009**; migrations 0010/0011 and the SCOUT tables are absent. All audit queries reported `rows_written=0`.
- Live Cloudflare Worker inventory checked 23 December: only Production Worker `autonomous-sales-hq` is present for this project; no dedicated Worker named `autonomous-sales-hq-preview` was found. Production's latest deployed version is **#31**, created 18 December 2026, and its D1 binding points to Production DB `dfbfb388-1e4a-454c-975f-9d66e3dc8428`, not Preview.
- Preview and Production each have **10 seeded roles, 0 enabled, 10 paused, 0 tasks**; `agents_globally_paused=true`, `outbound_globally_paused=true`, `automation_mode=assisted`. These are deterministic internal workflow handlers/readiness checks, not ten live autonomous AI agents.
- The integrated Preview deployment #12 is an older source commit, not the latest PR #30 candidate. Latest candidate code has not been deployed to Preview. Preview migration 0011 requires separate explicit Owner approval before any D1 write; Preview deployment requires a separate Owner approval. Authenticated Owner/non-owner checks, CRM end-to-end QA, desktop/mobile/tablet, keyboard/focus/zoom and accessibility review remain pending.
- Production schema migrations/release require separate Owner approvals. Commercial identity, tax treatment, exact service scope, delivery capacity, final price, payment/cancellation/support terms also remain undecided. Five services are Draft; the PKR 45,000 / 10–14-working-day Restaurant Digital Starter remains a planning placeholder, not an approved quote.
- No ready-to-quote offer or first sale is verified. No live SCOUT request, agent activation, outbound message, customer contact, payment, Preview/Production migration or deployment was performed by this work. AFSANA remains untouched.

---

Prepared: 15 December 2026
Repository: SyedHassanali24/autonomous-sales-hq
Status: implementation plan; it does not enable agents, connect providers, or authorize customer contact.

## Latest verified code increment — 22 December 2026

- Added **PULSE internal follow-up review**: Owner/Admin/Operator can mark a reminder reviewed from the Follow-ups panel. The acknowledgement is stored as a `lead_events` record with a matching audit entry and appears in the reviewed count/history. Open overdue/due/upcoming counts exclude reviewed items; the underlying reminder remains visible.
- Review is strictly internal: it does not prove a customer contact occurred, grant/revoke channel permission, create a reminder task, or send/queue a message. The endpoint accepts only the latest customer discovery with an existing follow-up date; stale reminders are rejected.
- Added regression coverage for review-state counts, latest-discovery validation, audit persistence and no-contact/no-outbound boundaries.
- Added **LENS public-hostname hardening**: public hostnames must use valid DNS label syntax and a named top-level label; IP literals, malformed labels, numeric-only TLDs and special-use `.onion`, `.arpa` and `.alt` suffixes are rejected before fetch. Regression tests cover these cases.
- Added **CRM Field Visit History** below the Business Profile's printable First-visit conversation card. Owner/Admin/Operator can record a dated factual visit attempt with a bounded outcome (owner unavailable, asked to return, not interested, conversation completed, or visit not completed), brief notes and the next step.
- Visit outcomes persist in the existing `lead_events` stream with a matching audit-log entry; no schema migration is required. Business Profile reads the latest 30 field-visit records separately from the general activity list.
- The validator rejects future/impossible dates, unknown outcomes and overlong text. Unexpected permission/proposal/score fields are ignored. The endpoint does not create a discovery record, lead score, proposal, task or contact permission and never sends a message. Real customer-confirmed needs still belong in the separate Customer discovery form; channel-specific permission stays separate.
- Application-code commit `6bfe889934ab162410d9385e44a5d6bd97b9f79d` passed exact-head CI [#1125](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50993411523): **76/76 test files and 530/530 tests passed**, dependency audit found **0 high/critical vulnerabilities**, and TypeScript/Worker type generation, Cloudflare build and D1 integration tests passed.
- LENS hostname regression tests cover malformed DNS labels, numeric-only top-level labels and the special-use `.onion`, `.arpa` and `.alt` suffixes. The Worker still relies on Cloudflare's deployed outbound `fetch()` IP protections for private/reserved resolved destinations; the new code does not implement independent DNS pinning. [Cloudflare outbound fetch protections](https://developers.cloudflare.com/workers/runtime-apis/fetch/#outbound-fetch-ip-protections).
- Estimated **software implementation progress: 81%**. Code-build estimate only; it is not 81% autonomous operation or first-sale completion. Integrated Preview, browser/mobile QA, approved external data/provider integrations and actual first-sale execution remain outstanding.
- PR #30 remains Draft/open/unmerged. This is code-only and has not been deployed. All ten agents remain paused, global/outbound pause remains enabled, and no customer outreach or Production/Preview write/deploy occurred.

## Current verified state — 22 December 2026

This dated snapshot supersedes older status statements in this roadmap where they conflict. All database checks described here were read-only.

### Production
- Production D1 migration ledger contains `0001`–`0009`; migration `0010` and `proposals.tax_evidence_ref` are not applied in Production.
- Five businesses and five contacts exist. Contact-permission records, discovery records, conversations, proposals and deals are all zero.
- The Production agency profile has one row, but the Owner identity attestation is not verified. There are zero active services and no published package; one package remains draft.
- All ten roles are paused and none is enabled; `agents_globally_paused=true`, `outbound_globally_paused=true`, `automation_mode="assisted"`; there are zero task rows.
- No customer transaction or first sale is recorded. Production data/settings were not changed during the 22 December audit.

### Isolated Preview
- Preview D1 contains migrations `0001`–`0010`; migration `0010_proposal_tax_evidence` checksum is `6c66ece7007e3283ccb6b5cadc6769c74d69cc67`.
- `proposals.tax_evidence_ref` exists as `TEXT NOT NULL DEFAULT ''`.
- The ten Preview roles remain paused; global agent pause and outbound pause are true; zero tasks are recorded. A direct read-only Preview snapshot on 22 December confirmed ten roles, zero non-paused enabled agents, zero task rows, `automation_mode="assisted"` and `rowsWritten=0`.
- The live Production Worker architecture was read from Cloudflare on 22 December: Production remains on version `b35eb0f9-bf8f-4d49-8292-704e770ee878` from 18 December; it is not PR #30.
- The integrated PR #30 candidate at source SHA `0371d6a0dc8094ec3f6fe4dea95b1557c28e372a` was deployed successfully to the isolated Preview by owner-dispatched run [#12](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/51006411215) on 22 December 2026. Stable URL: `https://harbour-table-demo-autonomous-sales-hq.eastwala12.workers.dev`; exact deployment URL: `https://9e9ae101-autonomous-sales-hq.eastwala12.workers.dev`; Preview ID: `c2125407bcb34ffc87372dca4f1154bc`; deployment ID: `9e9ae101-d8e3-4e72-a88d-032299d6291f`.
- Preview run #12 passed the read-only D1 migration/column checks, Preview-only configuration checks, Worker type generation and type-check, Worker build, **76/76 test files and 532/532 tests**, deployment dry-run, exact PR source recheck, deployment upload and post-deployment binding/identity checks. An Owner-authenticated Overview screenshot review subsequently showed the dashboard shell and primary navigation rendering. This is an Overview smoke check only; it is not full CRM, role, mobile, accessibility or end-to-end QA.

### Code and release verification
- PR #30 remains open, Draft and unmerged; consult the [live PR](https://github.com/SyedHassanali24/autonomous-sales-hq/pull/30) for its current head SHA and mergeability.
- Application-code commit `6bfe889934ab162410d9385e44a5d6bd97b9f79d` passed CI #1125: **76/76 test files and 530/530 tests passed**, high/critical dependency audit found **0 vulnerabilities**, and Worker TypeScript/type-generation/build plus D1 integration tests passed. [CI #1125](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50993411523).
- Subsequent documentation commits refresh release status and should be checked against the live PR before dispatch.
- PR #30 remains a candidate only. It has not been merged or deployed to Preview/Production. GitHub reports main as unprotected; required CI enforcement is not configured.
- The Production workflow on main is manual-only and owner-gated; ordinary pushes do not start Production deployment. The Preview workflow on main is also manual-only and attestation-gated.
- Integrated Preview deployment and an Owner-authenticated Overview smoke review are established. Remaining browser QA includes non-owner denial and direct-route checks, CRM workflow validation, mobile/tablet/desktop layout, keyboard/focus/zoom/accessibility, browser network inspection and a post-interaction D1 zero-write audit. A separate read-only Preview snapshot after run #12 showed all ten agents disabled/paused, both global pauses true, `automation_mode="assisted"`, zero task rows and `rows_written=0`.

### What “10 agents implemented” means
All ten role mappings have bounded deterministic internal handlers/readiness checks and local isolated-D1 execution coverage. They do **not** constitute ten autonomous AI agents:
- No LLM/provider calls, external lead discovery, external website research, inbox integration, outbound sending or customer contact is implemented.
- ORBIT's scheduled `orbit_queue_audit` remains diagnostic/read-only. Separate Owner-only endpoints allow an Owner to propose a one-step handoff from a succeeded parent task; the proposal is stored in the existing approvals table and creates no task until Owner approval. Approval rechecks the parent, target role, idempotency and pause conditions before creating one internal child task with a validated `depends_on` prerequisite. This is not autonomous multi-step planning, self-approval, task repair or independent chaining.
- SCOUT checks Source Registry metadata; it does not fetch sources or find leads.
- LENS audits saved evidence; it does not browse websites.
- SIGNAL checks existing score consistency; it does not autonomously rescore.
- ECHO creates deterministic internal drafts only. The Owner/Admin Compliance controls support read-only suppression review, with audited add/remove restricted to the Owner; exact-channel suppression is applied to manual and scheduled ECHO drafts. No message is sent or queued.
- RELAY, CLOSER, PULSE and STUDIO are internal summaries/readiness tools, not autonomous customer-facing operations. PULSE/CLOSER select the latest discovery per business with a deterministic ID tie-break; PULSE does not create persistent reminders or notifications.
- BEACON is read-only reporting.
- No Agent Office visual mock is implemented; keep that deferred unless the Owner explicitly requests it.
No merge, deployment, migration, agent activation, customer contact or Production/Preview database write was performed for this snapshot.



## Verified production baseline

The production Worker is deployed and serving 100% traffic. It has a 15-minute Cron trigger and D1 / Static Assets bindings. The latest deployment after documentation-only PR #7 succeeded. The live D1 database has all nine migrations recorded, one active owner, five business prospects, ten seeded agent roles, no queued tasks, no agent runs, and all agents disabled.

Workspace settings:
- agents_globally_paused = true
- outbound_globally_paused = true
- automation_mode = assisted
- default timezone = Asia/Karachi

The scheduler supports a fail-closed role-to-task map for all ten seeded roles: analytics runs read-only beacon_snapshot; follow_up runs read-only pulse_digest; sales_support runs deterministic closer_digest; conversations run relay_handover_digest; qualification runs signal_review_digest; proposals run studio_readiness_digest; lead_discovery runs scout_source_readiness_digest; research runs lens_evidence_digest; outreach runs permission-gated internal echo_draft_digest; and manager runs read-only orbit_queue_audit. Separately, Owner-only endpoints support a one-step approval-gated internal handoff from a succeeded parent task; a child task is created only after approval and remains subject to dependency and global-pause checks. ORBIT does not independently plan or chain work. These handlers do not call AI, browse external websites, discover prospects, send messages or contact customers.

## Design principles

1. One lightweight orchestrator; ten bounded role handlers, not ten always-on processes.
2. Every handler has a documented task contract, input/output schema, idempotency key, retry policy, quota and timeout.
3. Every task is scoped to one workspace and uses least-privilege data access.
4. AI-generated claims must link to source evidence or be marked as unverified hypotheses.
5. No customer-facing message, proposal delivery, contract acceptance, payment collection or payment verification is autonomous.
6. Public contact details are not consent. Channel-specific permission and suppression are checked at send time.
7. STOP ALL cancels queued work and prevents new claims. Outbound pause remains an independent hard gate.
8. Start with internal/read-only capabilities; external research and communications require separate approvals.
9. Every task writes a concise run record, output reference, usage/cost counters and auditable failure reason.
10. Do not enable scheduled runs until the relevant handler is deployed and its tests pass.

## Role-by-role target

| Agent | Intended real job | First safe capability | Dependencies / hard gates |
|---|---|---|---|
| ORBIT | Coordinate tasks, approvals and handoffs | Validate task dependencies and queue only eligible internal tasks | Scheduler tests, idempotency, STOP ALL, owner controls |
| SCOUT | Find suitable businesses | Import/review from one explicitly approved source adapter; retain source URL and timestamp | Source terms review, permitted API/access, quota, dedupe, provenance |
| LENS | Research a business | Research a user-selected or approved public business website and store source-backed observations | SSRF/private-IP blocking, redirect validation, size/time limits, robots/terms review |
| SIGNAL | Qualify opportunities | Re-score only records with sufficient evidence and show factor-level explanations | Defined signal inputs, stale-score handling, no invented needs/budget |
| ECHO | Prepare outreach | Draft a clearly AI-assisted, personalized message for owner review | Verified business need, permitted source, channel and purpose checks before any future send |
| RELAY | Manage conversations | Record manually supplied inbound interactions and prepare a human handover summary | Inbox integration or manual entry; no automatic replies |
| CLOSER | Support sales | Suggest discovery questions and next steps from recorded customer statements | Confirmed discovery record; no negotiation or promises |
| PULSE | Manage follow-ups | Create internal reminders only where a customer-approved next step and date exist | Explicit follow-up permission, correct channel, opt-out/suppression check before any send |
| STUDIO | Prepare proposals | Draft internal proposals only after explicit proposal request by a confirmed decision-maker and active approved package | Existing Proposal Desk gate; owner approval; tax/scope/price checks |
| BEACON | Report performance | Read-only daily funnel and verified-revenue snapshot | Count revenue only from owner-verified paid deals |

## Delivery sequence

### Stage A — make the task engine role-aware (internal only)

- Replace the single dry_run-only executor with an explicit allowlist of task types and role-to-task mapping. **Implemented in draft PR #30 for all ten role mappings as bounded internal-only handlers/readiness checks.**
- Retain the `dry_run` heartbeat as a no-side-effect task; each role-specific handler remains internal-only.
- Add a read-only BEACON snapshot first: counts for businesses by stage, discovery records, proposals by status, deals by payment state, verified revenue, task failures and agent activity. **The shared report builder is now also callable as an internal scheduled/manual task for the analytics role.**
- Keep SIGNAL's current agent task read-only: it checks the latest saved score, priority and evidence completeness. Autonomous rescoring remains pending and must never invent need, budget or contactability.
- Validate claim-token ownership on every completion and failure path.
- Add unit tests for role/task mismatch, global pause, agent disabled, retry exhaustion, duplicate task keys and STOP ALL.

Acceptance for the implemented internal phase: all ten role-task mappings execute in isolated local D1, role mismatches fail closed, and tasks record zero AI calls/outbound messages with no customer-facing side effects. Live Preview execution and browser QA remain pending.

### Stage B — internal customer-workflow assistance

- CLOSER: deterministic summary of the latest saved discovery facts, unknowns and safe next-step suggestions (implemented; no proposal or customer message).
- PULSE: read-only classification of saved customer-agreed follow-up dates as upcoming, due today or overdue. Persistent reminder creation and notifications are not implemented.
- STUDIO: read-only readiness scan for explicit proposal requests, confirmed decision-makers and active packages; the separate Proposal Desk retains owner approval gates.
- RELAY: manual inbound interaction logging and verbatim handover summaries (implemented); inbox connectors and automatic replies remain deferred.

Acceptance for current code: summaries/readiness results are stored in internal task/run history. They do not create outbound messages, customer notifications or autonomous proposals.

### Stage C — approved research

- SCOUT: one source at a time, owner-reviewed registry entry, documented terms, permitted access method, explicit automation approval, daily quota and dedupe.
- LENS: public website research only for approved hostnames. Block localhost, private, link-local, reserved and metadata IP ranges; re-check every redirect and DNS resolution; enforce response size, content type, timeout and request limits.
- Store factual observations separately from model interpretation and keep captured-at timestamps.
- Never scrape login-protected sites, bypass CAPTCHAs, or ignore source terms.

Acceptance: every record has verifiable provenance, source approval and quota evidence; disallowed hosts and access methods are blocked.

### Stage D — AI drafting and inbound conversations

- Add an approved AI provider only after owner selects a provider, budget/quota and secret-management route.
- ECHO creates drafts only; disclose AI assistance in the draft workflow.
- RELAY may summarize inbound messages only after an authorized inbox connector and privacy review.
- Require owner review before any future send. A send must pass current permission, channel, purpose, suppression, opt-out, platform policy, rate limit and audit checks.
- Never infer consent from a published phone number or email address.

Acceptance: no message is sent by default; the app records the exact approver and permission evidence for any separately approved send.

#### Preliminary free-first provider candidate — 22 December 2026 (not approved or enabled)

Cloudflare Workers AI is a possible first provider for **internal drafting only** because the existing application already runs on Workers. The following is a researched candidate, not a provider selection or permission to transmit CRM/customer data:

- Candidate model: `@cf/zai-org/glm-4.7-flash`. Cloudflare currently lists it as available on Workers Free; the model page lists multilingual text generation and function calling. Validate Roman Urdu, Urdu and English quality on synthetic test prompts before any production use. [Model page](https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/) · [Free-tier model eligibility](https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/).
- Free allowance: 10,000 Neurons per day. On Workers Free, requests beyond the daily allocation fail; on Workers Paid, usage above the same free allocation is billed at $0.011 per 1,000 Neurons. Do not add a paid plan, AI Gateway credits, or paid-only models for this project without a separate Owner decision. [Current pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).
- A Workers AI binding must be added in `cloudflare.config.ts` before inference. Local development with a remote AI binding still calls Cloudflare and consumes real account usage; unit tests must use a mock and must never call a live model. [Binding docs](https://developers.cloudflare.com/workers-ai/configuration/bindings/).
- Workers AI's standard inference terms describe zero retention for normal stateless inference and no training on Customer Content, but prompts are still processed by Cloudflare. Avoid personal contact details, credentials, private conversation content and unnecessary customer data; do not enable prompt/response logging or caching by default. [Data usage](https://developers.cloudflare.com/workers-ai/platform/data-usage/).
- Required architecture before implementation: provider flag defaults OFF; Owner-only manual invocation for internal drafts; explicit model allowlist; bounded input/output tokens and request rate; per-day usage visibility and a hard stop; no paid fallback; no auto tool execution; no sending, scheduling, outreach or customer contact; human review before any use of generated text. Provider activation and any CRM data transfer require separate approval.

No AI binding, provider call, billing-plan change or customer-content transfer has been made by this roadmap update.

### Stage E — first-sale pilot

- Only after legal/tax identity, service scope, costing, delivery capacity, support, cancellation terms and package price are owner-approved.
- Pilot with a small number of real Karachi restaurant prospects.
- Count the first sale only after real customer acceptance and independently verified payment evidence.
- Review delivery outcome, actual hours, gross margin and customer feedback before scaling.

## Required implementation test matrix

- Agent disabled; global pause true; outbound pause true.
- Agent enabled but scheduler globally paused.
- Unknown task type and role/task mismatch.
- Duplicate daily and manual idempotency keys.
- Expired lease, retry backoff and max-attempt exhaustion.
- STOP ALL during queued and running tasks.
- Source registry under review / blocked / approved.
- SSRF redirect, private IP, oversized body, unsupported content type and timeout.
- No discovery record; no confirmed decision-maker; no explicit proposal request.
- No permission; wrong channel; expired permission; revoked permission; suppression entry.
- Proposal package inactive or service inactive.
- Deal accepted but payment unverified; revenue remains zero.
- Owner-verified payment; revenue counted exactly once.

## Current non-negotiable status

- All ten agents stay disabled until their role-specific handler exists and passes the test matrix.
- agents_globally_paused stays true during implementation.
- outbound_globally_paused stays true; no customer-facing automation is enabled.
- No new provider, paid queue, paid storage or external integration is assumed.
- The AFSANA repository, Worker, database and website remain completely separate and untouched.

## Delivery status refresh — 16 December 2026

### Stage A: BEACON read-only snapshot — implemented in draft PR #30

The integrated release candidate now includes:
- Worker endpoint: `GET /agents/beacon/report`.
- Analytics screen with a clearly labelled BEACON read-only report.
- Business count and pipeline-stage breakdown.
- Discovery-record count, proposal statuses, deal/payment-verification states and currency-grouped verified revenue. Revenue counts only deals with `status='won'` and `verification_status='verified'`.
- Task and agent-run counts, total agent roles, enabled-agent count, and active services/packages.
- **First-sale readiness:** setup gates for legal-name presence, verified agency identity and active service/package; separate milestone counts for confirmed decision-maker discoveries, proposals, accepted projects and verified paid deals.
- A generated-at timestamp and explicit notes that no task is enqueued, no AI is called, no external source is read and no customer is contacted.

The first-sale metrics are SELECT-only and are not a readiness approval. A recorded legal name does not verify identity; a proposal is not acceptance; a pending-payment deal is not revenue. The UI presents these milestones separately and reports only independently owner-verified cleared-payment deals as paid sales.

The owner-only Agency Profile form now includes an optional legal-name field, blank by default. It accepts only a value entered by the owner, stores no assumed legal identity, and every profile save keeps `identity_verified=0` until a separate evidence-verification process is completed.

BEACON and the legal-name form are part of draft, unmerged PR #30. Latest application/test head is `32af2899cbcedd6a9c2e4e07417a2fdf42bacc7c`; CI #479 (`49760354962`) passed **31 test files / 175 tests**, Worker/TypeScript type-check and Cloudflare build. Current docs head `4a3844673c1b9a0a412eafd4d2329369782efced` passed CI #484 (`49761301614`) with 31 test files / 175 tests and the same build/type-check gates.

### Still pending in Stage A

BEACON was the first bounded capability; the integration branch now has ten bounded internal task handlers/readiness checks, not a completed autonomous agent engine. All remain code-only until release gates pass. The following are not implemented/approved as autonomous operations:
- Autonomous multi-step ORBIT planning/chaining remains unimplemented. The current one-step internal handoff is Owner-proposed and Owner-approved; ORBIT cannot select or approve work by itself.
- Automatic SIGNAL rescoring remains pending; the current SIGNAL task only audits the latest stored score for consistency/evidence completeness.
- Autonomous external actions remain gated: SCOUT external discovery, LENS external research, ECHO sending, and all provider-backed customer contact.
- Automated unit/local-D1 coverage for role/task mismatch, disabled agent, global pause, STOP ALL races, idempotency, leases and retry exhaustion is included in the passing 491-test candidate. Live Preview/browser end-to-end QA remains outstanding.

### Actual runtime state — unchanged

- Ten agent role records are seeded; all remain `enabled=0` and `status='paused'`.
- `agents_globally_paused=true`, `outbound_globally_paused=true`, `automation_mode='assisted'`.
- No agent runs or queued tasks are present in the latest read-only production audit.
- The report does not activate any agent or change runtime state.
- Do not describe seeded roles as operational AI agents. No Agent Office visual mock is included. Keep that separate UI deferred unless the Owner explicitly requests it.

### Release boundary

The BEACON report and Analytics UI are not yet in production. PR #30 remains draft and unmerged. Preview ledger 0001–0010 and the required tax-evidence column were verified read-only on 21 December 2026. The integrated Preview deployment still requires the owner-gated workflow on main and a final explicit Preview deployment approval; this workflow version must first arrive on main through the safe PR #33 release order. No production deployment or database writes are authorized by this roadmap update.


### Existing SIGNAL input path — human-entered, not autonomous

The CRM currently exposes an owner/admin/operator-entered SIGNAL score form. It requires all five weighted factors and a separate evidence note/reference for each factor. The UI and API both state that evidence notes are user-entered and not independently verified, contactability is not marketing consent, and the score is not verified buying intent.

The score is a deterministic weighted calculation, not an AI model or autonomous research result. Its write path is now atomic in PR #30: lead score, business priority, lead event and audit row are committed through one D1 batch, with regression coverage in `tests/scoring.test.ts`.

This does **not** implement autonomous SIGNAL rescoring. Automatic rescoring remains blocked until the product defines which stored evidence is sufficiently current, how stale or conflicting evidence is handled, and how an owner can inspect/reject a proposed score. No agent handler or scheduled run is enabled by this update.


### Recent reliability hardening — draft PR #30

The integrated candidate now commits the CRM record and its dependent event/audit rows together for business creation/update, manual CSV import, contacts, source evidence and review, customer discovery, SIGNAL scoring, inbound conversations, service/package catalog changes, agency profile, team-member changes, proposal creation/approval/acceptance/payment verification, and scheduler controls.

The CSV import rechecks business identity inside each insert so concurrent imports cannot create a second matching domain/name-city record. Dependent contact/source/event rows are skipped if that business insert did not succeed; returned import counts and the audit snapshot are derived from the actual committed batch state.

Scheduler task/run transitions are reconciled so STOP ALL and expired leases cannot leave a cancelled task represented as a successful agent run. The executor now uses an explicit role-to-task allowlist for all ten seeded roles. BEACON, PULSE, CLOSER, RELAY, SIGNAL, STUDIO, SCOUT, LENS, ECHO and ORBIT have bounded internal task handlers/readiness checks. ORBIT's scheduled queue-audit handler is read-only; a separate Owner-only approval flow supports one-step internal handoffs from succeeded parent tasks, but ORBIT does not independently plan, approve or chain work. The executor does not call an LLM or contact customers.

These changes are code and tests in draft PR #30 only. No live CRM data, Preview D1 or production D1 was changed. PULSE currently summarizes saved follow-up dates only, selecting the latest discovery per business with a deterministic discovery-ID tie-break; it does not create persistent reminder rows or send any notification.


### Role-aware internal scheduled handlers — implemented in draft PR #30

- `analytics` maps to `beacon_snapshot`; `follow_up` maps to `pulse_digest`; `sales_support` maps to `closer_digest`; `conversations` maps to `relay_handover_digest`; `qualification` maps to `signal_review_digest`; `proposals` maps to `studio_readiness_digest`; `lead_discovery` maps to `scout_source_readiness_digest`; `research` maps to `lens_evidence_digest`; `outreach` maps to `echo_draft_digest`; and `manager` maps to `orbit_queue_audit`.
- The shared BEACON report builder performs SELECT-only queries and is reused by both the authenticated Analytics endpoint and the scheduled/manual task handler.
- The PULSE digest reads only the latest discovery record per business and its recorded follow-up date and next step. It labels upcoming, due-today and overdue items; it does not invent dates, create extra reminders or notify a customer.
- The CLOSER digest reads only each business's latest saved discovery record and uses the deterministic `buildCloserSummary` helper to highlight recorded facts, unknown fields and safe next-step suggestions. It does not infer buying intent, budget or consent, and does not create a proposal.
- The RELAY digest reads the latest inbound message in each open conversation, preserves the body verbatim, and labels it as owner-review-required. It does not interpret intent/urgency, reply, notify or grant consent.
- The SIGNAL review reads only the latest stored score per business, recalculates the deterministic weighted total, checks priority consistency and counts evidence notes without rewriting the stored score or CRM priority.
- The STUDIO digest reads only explicit proposal requests from confirmed decision-makers and currently active packages, and flags missing need/scope/request evidence. It never selects a package, creates a quote or draft, or sends a proposal.
- The SCOUT readiness task reads only Source Registry metadata and identifies owner-reviewed documented APIs with HTTPS terms and quotas. It does not fetch any source or discover leads.
- The LENS digest reads only saved business source rows and the latest owner-review event. It separates owner-reviewed, rejected and unverified evidence and never fetches or refreshes a website/API.
- The ECHO digest uses the existing deterministic `buildEchoDraft` helper only when a linked contact, supported exact channel, current evidence-backed `customer_requested_service_response` permission, required contact detail and no prior outbound reply are present. Drafts are internal-only and never sent/queued.

- The ECHO digest prepares deterministic internal drafts only for the latest inbound message in an open conversation with a linked contact, current evidence-backed permission for that exact channel, required contact details, and no prior outbound reply. Drafts are not sent or queued; no customer is contacted.
- The ORBIT task reads queued/running/failed task metadata, agent enabled/status flags and the global pause state, then flags expired leases, incomplete claims, paused/disabled-agent queues, failures and role/task mismatches. It performs no claim, enqueue, retry, repair or cancellation.
- All ten role-task results are stored in task results and agent-run history; task status and run status are committed together under the existing claim-token check.
- The scheduler rechecks the global pause at task insertion and again at claim time. Claim SQL permits each task type only for its mapped role; unknown role/task combinations fail closed.
- Manual Run now uses the same role mapping and idempotency; it does not bypass owner-only controls.
- The scheduler remains internal-only: no AI provider, external website fetch, lead discovery, outbound message or customer contact was added.

These are ten bounded internal task handlers/readiness checks, not a completed autonomous agent engine. They are code in draft PR #30; all production roles remain disabled and the global pause remains active.

### Still pending in Stage A

- ORBIT dependency-aware task creation, orchestration and human-approved handoffs remain pending. The scheduler now enforces optional `input_json.depends_on` prerequisites fail-closed, but does not create dependency tasks or perform handoffs.
- SIGNAL evidence-bound rescore handler.
- ORBIT currently provides read-only queue audit only; dependency-aware orchestration/handoffs remain pending. All ten roles have bounded internal handlers/readiness checks, but browser QA and separate owner approval are still required before any role activation.
- End-to-end tests for role/task mismatch, disabled agent, global pause, STOP ALL races, idempotency, leases and retry exhaustion.


## Scheduler verification refresh — 19 December 2026

This section supersedes the earlier blanket statement that all scheduler safety coverage remains pending. The coverage is local automated testing only; it is not evidence of live Preview or Production agent execution.

### Verified in the integration candidate

- Role-to-task mapping and unknown-role rejection: `tests/taskPolicy.test.ts`.
- Owner-only schedule edits, idempotent manual queueing, queued-task cancellation, atomic audit, and STOP ALL pause/disable/cancel reconciliation: `tests/schedulerAtomicity.test.ts`.
- Sequential lease claims and one-task-at-a-time execution ordering: `tests/schedulerSequentialLease.test.ts`.
- Manual Run now pause-race rechecks and conflict behavior: `tests/manualRunPauseRace.test.ts`.
- Worker HTTP/D1 checks confirm only Owner can cancel a queued task; disabled agents cannot be run; STOP ALL cancels the test task, clears its claim/lease, disables agents and leaves outbound paused. The test suite does not invoke a real provider or contact a customer.
- Task Monitor HTTP/D1 tests verify Owner/Admin-only reads, running/queued/history ordering, result-summary allowlisting and redaction of raw payloads, customer message text, claim/lease details, idempotency keys and internal error data.
- Scheduler status and agent settings HTTP/D1 tests verify Operator/Viewer denial, Admin redaction of private schedule/quota values, Owner-only detailed configuration, and no side effects while the global pause remains true.
- BEACON, PULSE, CLOSER, proposal-readiness and task monitor report reads are locally verified as non-mutating. All such checks use local isolated D1 fixtures.
- New `tests/schedulerLeaseRecovery.integration.test.ts` invokes the actual exported Worker `scheduled()` entrypoint against isolated local D1. It verifies: one retryable expiry with bounded backoff; a three-attempt crash/recovery sequence with +5/+10 minute backoff then terminal failure at `max_attempts`; an expiry exactly at scheduler time; a lease expiring 1 ms later remaining untouched; and a `running` task with a NULL lease being recovered instead of remaining stuck. The repeated-crash scenario simulates the persisted claim/lease/attempt increment in the local fixture, then invokes the actual Worker reaper after each simulated process crash. It is not evidence of a deployed Preview execution or of a live worker crashing.
- New `tests/schedulerExecution.integration.test.ts` executes the actual Worker `scheduled()` entrypoint against isolated local D1. One test executes ORBIT and BEACON; a second enables only the ten seeded roles inside the local fixture and processes all ten role-mapped tasks across five scheduler ticks (two claims per tick). All ten tasks and matching `agent_runs` succeed; each task is claimed once, outputs record zero AI calls/outbound messages, and message/deal/event/audit row counts remain unchanged. This validates local internal handlers only; no live role was activated and no customer data was contacted.

The exact combined application/test verification is commit `534d2793c2081d3f05f8a2d7859c7f275991712c`, CI [#50464304706](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50464304706): **406/406 tests, 65/65 files**, plus TypeScript/type generation and Worker build. The existing 43 Worker HTTP/D1 integration tests remain green. Lease-run history records distinct summaries for retry requeue versus terminal exhaustion.

### Still pending / not implied by these tests

- A repeated lease-expiry cycle following live scheduler claims, and the same checks inside a deployed integrated Preview Worker, remain unverified. CI covers the actual Worker `scheduled()` reaper on isolated local D1, with test-fixture claim-state simulation for three successive process-crash attempts.
- Browser/UI verification of scheduler/task monitor and all ten role panels against the integrated Preview deployment.
- Owner-approved deployment and separate authorization before any role activation. All ten Production roles remain disabled/paused in the last documented read-only Production snapshot; the global pause and outbound pause remain on.
- ORBIT dependency-aware orchestration/handoffs, autonomous SIGNAL rescoring, external SCOUT/LENS provider-backed discovery/research, ECHO sending and all provider-backed customer contact are still not implemented/approved as autonomous activities.

### Release boundary correction

- PR #32 merged on 18 December 2026, so the manual owner-gated Preview workflow is now present on `main`. It has not been dispatched for this integrated candidate.
- PR #33 remains the Draft/unmerged Production-safety change. `main` protection status is unverified through the connected GitHub permission (no rulesets were returned and the classic branch-protection endpoint was not readable); its actual Production workflow still includes a push-to-main trigger. No deployment, remote D1 mutation, agent activation or customer outreach occurred in the verification above.

## Owner-triggered one-page LENS inspection — 22 December 2026

**Status: implemented and CI-verified in the unmerged PR #30 candidate; not deployed.** This is a controlled manual research capability, not automated prospect discovery or a scheduled autonomous research agent.

### What is now implemented

- An Owner can request one inspection from a business profile only for a source explicitly recorded as a `permitted_public_page`.
- The exact page hostname must match a Source Registry entry the Owner has approved as `official_website` + `manual_research`, with a recorded HTTPS Terms URL, owner, review timestamp and evidence note. The Registry entry must keep `automation_allowed=0`.
- The inspector makes one HTML GET request. It does not crawl links, recursively discover pages, add a business or contact, alter scores/priorities, create a task, prepare a proposal, or send a message.
- The response is bounded to 256 KiB, a 7-second request timeout, HTTP 200 and HTML/XHTML content only. At most two redirects are followed, and each redirect must remain on the exact approved origin.
- It extracts only a compact factual snapshot: page title, meta description, same-host canonical URL, up to eight H1/H2 headings, mobile viewport declaration, structured-data presence, contact/WhatsApp-link presence, selected social-link presence, noindex signal, response size and timestamp.
- The raw HTML and actual email/phone link values are not stored in the inspection report. The snapshot and an audit event are stored against the selected source.
- The UI shows the snapshot and prepares a factual evidence-summary draft. The Owner must review/edit it and separately submit an evidence note before the source can be marked verified. An inspection alone never verifies a source.

### Safety and limitations

- The helper rejects literal IP hosts, localhost/internal/test/example suffixes, embedded URL credentials, non-HTTPS URLs, non-default ports, host changes and paths outside the approved base path.
- **DNS-rebinding / resolved-address pinning is not independently guaranteed by this implementation.** Owner approval and hostname checks do not replace a network-level SSRF/DNS control. Keep the operation Owner-triggered, one-page and disabled for scheduled/automated use until that additional hardening and Preview network review are complete.
- This is not browser rendering: JavaScript-only content, authenticated pages and content loaded by client-side scripts are not inspected.
- It does not infer a digital gap, customer need, buying intent, budget, decision-maker, consent, SEO ranking or commercial opportunity. A human must independently assess the extracted facts.
- The LENS role's scheduled `lens_evidence_digest` remains a read-only saved-evidence audit; this new route is a separate Owner action and does not enable the LENS agent.

### Validation and release boundary

- Exact integration candidate head: `126710fa41fa7f5b8a98c0b837df8e205d7befd2`.
- Exact-head CI #1079 passed: **73/73 test files and 515/515 tests**, locked dependency audit **0 vulnerabilities**, Worker TypeScript/binding checks and Cloudflare build. [CI #1079](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50978128387).
- New tests cover exact approved-host/path checks, IP/local/internal host rejection, metadata extraction and contact-value redaction, same-origin redirects, unsupported HTTP/content types, response-size ceiling, timeout/failure behavior, and an Owner-only Worker HTTP/D1 path with audit persistence and zero task/message/permission creation.
- The tested website is a synthetic MSW fixture in isolated test infrastructure; no real business website was fetched during CI.
- PR #30 remains Draft/open/unmerged. The new capability is code-only and has not been deployed to the integrated Preview or Production. Owner browser, network and accessibility QA remain mandatory.
- No Production D1 write/migration, agent activation, outbound message, customer contact or AFSANA change occurred.

## LENS digital-presence observations — 22 December 2026

The one-page report now includes a compact owner-review checklist derived from page markup:
- H1 heading count, total image count and images with no `alt` attribute.
- Open Graph title, description and image tag presence (reported separately).
- JSON-LD or schema.org microdata presence.
- Existing observations for missing title/description/headings, mobile viewport, noindex, and contact path.

These are observable page-level implementation signals only. They are not an SEO score, search ranking, accessibility certification, proof of customer demand, or guarantee that a service will improve sales. Empty `alt=""` attributes are treated as intentionally empty rather than missing. The UI displays the observation list and includes relevant counts in the Owner-review evidence draft.

Cloudflare's deployed Workers global `fetch()` has an additional edge-side guard: its current documentation states that outbound requests to hostnames resolving to reserved/private, loopback, link-local and internal Cloudflare ranges are blocked. The LENS implementation still does not pin an IP address itself; actual deployed behavior must be checked in the integrated Preview, including redirect chains and error handling. See [Cloudflare Workers outbound fetch IP protections](https://developers.cloudflare.com/workers/runtime-apis/fetch/#outbound-fetch-ip-protections).

Exact extension head `90bc0f67f4f5d1f4106f707b411a37a4a7459b05` passed CI [#1085](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50979189293): **73/73 test files, 515/515 tests**, dependency audit **0 vulnerabilities**, TypeScript checks and Cloudflare Worker build. Synthetic HTML fixtures are used; no real business site is fetched in CI.

## LENS internal service-review brief — 22 December 2026

**Status: implemented and exact-head CI-verified in the unmerged PR #30 candidate; not deployed.**

### What it does

- From a saved one-page LENS snapshot, the Owner can generate an internal service-review brief from the business profile.
- The brief groups observed page-level findings into discussion areas: mobile website review, website content/metadata, social-sharing previews, image accessibility, local-business markup, contact journey and page structure.
- Each finding includes its specific observation and a question to validate with the business. The brief also carries the source URL and exact inspection timestamp.
- The brief is persisted as a business activity event and audit record, then shown on the business profile. It does not fetch the website a second time.
- The operation is Owner-only, requires a prior inspection, and is blocked if the source has been rejected.
- Older snapshots are supported conservatively: when Open Graph, H1 or image-alt metrics were not captured by the earlier inspector version, the brief does not invent missing findings; the UI labels those metrics as not measured.

### Explicit non-actions

- This is not a customer-facing proposal, quote, email, WhatsApp message or outreach.
- It does not create or modify a lead, contact permission, score, CRM priority, deal, task, proposal or service package.
- It does not infer buying intent, customer need, budget, consent, SEO ranking or expected sales.
- Every observation and potential discussion area must be checked with the business before any service is proposed.

### Exact verification

- Exact integration candidate head: `dc74a69dec44e5ce97471feecef2b6d00cb213d0`.
- Exact-head CI [#1101](https://github.com/SyedHassanali24/autonomous-sales-hq/actions/runs/50980176411) passed: **74/74 test files and 519/519 tests**, dependency audit **0 vulnerabilities**, TypeScript/Worker checks and Cloudflare build.
- Worker HTTP/D1 coverage verifies Owner-only access, requirement for a saved inspection, persistence and profile read-back, rejection of rejected sources, audit logging, and unchanged score/priority plus zero new tasks, messages or contact permissions.
- Pure helper tests verify factual findings, no invented findings for complete pages, correct noindex handling and backward compatibility with legacy inspection snapshots.
- CI uses synthetic HTML fixtures and isolated local D1 only. No live business website was fetched.

### Release boundary

PR #30 remains Draft/open/unmerged. This code is not deployed to Preview or Production. Integrated Preview, real-site network behavior, Owner/non-owner browser QA and responsive/accessibility checks remain outstanding. All ten agents remain paused and outbound remains globally paused. No Production deployment, remote D1 write/migration, agent activation, customer contact or AFSANA change occurred.
