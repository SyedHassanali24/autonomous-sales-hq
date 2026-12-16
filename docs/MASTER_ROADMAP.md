# Autonomous Sales HQ — Master Roadmap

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

## Integrated owner-review candidate status — 16 December 2026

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

Seven of the ten existing roles now have bounded internal-only task handlers in draft PR #30: BEACON, PULSE, CLOSER, RELAY, SIGNAL, STUDIO and SCOUT's source-registry readiness check. ORBIT, LENS and ECHO remain on the inert dry-run heartbeat pending separately gated orchestration, approved research and permission/provider capability. All ten production roles remain disabled; the global and outbound pauses remain enabled. This is code and CI evidence only, not a Preview or production deployment.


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
