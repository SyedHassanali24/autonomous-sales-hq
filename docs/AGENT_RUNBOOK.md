# Agent Runbook

Every role begins disabled. The scheduler uses one bounded task engine; it does not run ten always-on AI processes. The current role-aware handlers are internal-only and do not call an AI model, browse external websites, discover prospects, send customer messages, negotiate, or process payments.

## Role-aware internal tasks in the integrated draft

| Agent | Role | Bounded internal task | What it does not do |
|---|---|---|---|
| ORBIT | Central manager | `orbit_queue_audit`: read-only queue, dependency and role/task consistency audit; owner may create a handoff proposal from a succeeded task | Does not autonomously create tasks or approve handoffs; only an Owner decision can queue one internal dependent task |
| SCOUT | Lead scout | `scout_source_readiness_digest`: checks the Source Registry for owner review, documented API, HTTPS terms and quotas | Does not query a source or discover/import leads |
| LENS | Research | `lens_evidence_digest`: reviews saved source evidence and owner-review history | Does not fetch websites or update scores |
| SIGNAL | Qualification | `signal_review_digest`: checks stored score consistency, priority alignment and evidence completeness | Does not rescore leads or infer buying intent |
| ECHO | Outreach | `echo_draft_digest`: prepares a deterministic internal response draft only for eligible, permission-checked inbound conversations | Does not send, queue or schedule a message |
| RELAY | Conversations | `relay_handover_digest`: preserves the latest inbound message for human review | Does not infer intent or urgency and does not reply |
| CLOSER | Sales support | `closer_digest`: summarizes the latest saved discovery facts, unknowns and bounded next steps | Does not infer budget, buying intent or consent; creates no proposal |
| PULSE | Follow-up | `pulse_digest`: classifies recorded customer-agreed follow-up dates as overdue, due today or upcoming | Does not create reminder rows or send notifications |
| STUDIO | Proposals | `studio_readiness_digest`: checks readiness from explicit proposal requests, confirmed decision-makers and active packages | Does not select a package, create a quote or send a proposal |
| BEACON | Analytics | `beacon_snapshot`: read-only funnel, verified-revenue and first-sale readiness report | Does not activate services or change CRM data |

These are code-level capabilities in the integrated draft PR #30. They are not evidence that the corresponding production roles are enabled or have run. Production agent roles remain disabled and the global pause remains on.

## Task contract and scheduler controls

- The task engine accepts only the explicit role-to-task allowlist above, plus the `dry_run` heartbeat task; role/task mismatches fail closed.
- Every task has an idempotency key, bounded attempt count and claim-token/lease protections.
- Optional task dependencies are declared as `input_json.depends_on`: an array of at most 10 existing task IDs. The scheduler claim and run-start gates fail closed unless every dependency is a text ID (1–128 characters) whose task status is `succeeded`. Missing, failed, cancelled, pending, malformed, self-referencing and cyclic dependencies therefore remain unclaimable. ORBIT handoffs are owner-initiated: the Owner may propose a mapped internal task from a succeeded parent; a pending approval creates no task. Approval rechecks the parent, target role mapping, target dry-run enablement and global outbound pause, then inserts exactly one idempotent child task with the succeeded parent in `depends_on`. The child can remain queued while the global scheduler pause is active.
- The scheduler re-checks global pause and agent-enabled state when work is enqueued and claimed. STOP ALL takes precedence and prevents further claims.
- Dry-run heartbeat output records `ai_calls=0`, `lead_discovery=not_run`, and `outbound_messages=0`.
- Role-specific task outputs are stored in internal task/run history. They do not create customer-facing sends, proposals, payment records or sales.

## Schedule and defaults

- One Cron wake-up every 15 minutes in UTC.
- Per-agent wake time is stored in `schedule_json` and interpreted in the agent's IANA timezone.
- Default timezone: Asia/Karachi. Default wake time: 09:00.
- A daily idempotency key prevents duplicate scheduled tasks for one agent and local date.

## Controls

- Owner can enable or pause one agent and configure its wake time.
- Global STOP ALL disables every agent and cancels queued/running tasks.
- Resume only removes the global pause; it does not re-enable agents.
- No outbound work is allowed while global outbound pause is true.
- A role-specific internal task remains unavailable when its agent is disabled or global pause is active.

## Outbound suppression hard gate — not yet implemented

The initial D1 schema contains a workspace-wide `suppression_list` keyed by `contact_fingerprint` and `channel`. The current manual and scheduled ECHO draft eligibility paths check an active, unexpired, evidence-backed permission for the exact channel, but they do **not** query `suppression_list`. This is not a live sending path: ECHO only returns deterministic internal drafts with `send_enabled: false`; it does not send or queue messages, and outbound messaging remains unimplemented.

Do not enable or add any outbound sender on the strength of ECHO's current permission check. Before any future outbound capability can be considered, the implementation must:
- Define and document one canonical contact-fingerprint function (normalization, hashing, channel-specific inputs and versioning) and use it consistently for both opt-out writes and send-time lookups.
- Add explicit opt-out / unsubscribe capture and owner-visible audit history. An opt-out must immediately block the matching channel and must not be silently removed by contact or business cleanup.
- Recheck the current permission, revocation/expiry, workspace-wide suppression entry, channel, purpose, global outbound pause and owner approval immediately before a send. A draft-time check alone is insufficient; the final send gate must be race-safe/atomic with the send-queue transition.
- Add positive and negative tests for each supported channel: suppressed fingerprint, alternate channel, malformed or missing fingerprint, opt-out after draft creation, withdrawn/expired permission, concurrent opt-out versus queue attempt, global pause and audit evidence.
- Complete a separate privacy/retention review for the workspace-wide suppression store before any bulk-clear or deletion feature is offered.

Until those gates are implemented and independently tested, the suppression table must be treated as a reserved safety control, not as evidence that opt-outs are already enforced. ECHO remains internal-only and outbound remains paused.

## Deferred capabilities

Approved-source discovery, website research, live scoring, AI-generated content, inbox integrations, outbound messaging, quote delivery and customer onboarding remain separate work and approval stages. No provider, paid storage or paid proxy is assumed. Public contact details never imply permission to contact.


## ORBIT owner-approved handoffs

- `GET /approvals` returns sanitized ORBIT handoff approval summaries to Owner/Admin; raw draft JSON and task inputs are never returned.
- `POST /tasks/:id/handoff-proposals` is Owner-only and accepts only a target agent ID. The parent must already be `succeeded`; the target must map to a bounded non-heartbeat internal task other than ORBIT. One pending/approved handoff per parent/target pair is allowed.
- A proposal writes only an `approvals` row and an audit event. It does **not** create a task, enable an agent, resume the scheduler, call a provider or contact a customer.
- `POST /approvals/:id/decision` is Owner-only. Reject records the decision and audit event without creating a task. Approve revalidates the succeeded parent, exact role-to-task map, target agent `enabled=1` and `status='dry_run'`, and requires `outbound_globally_paused=true`.
- An approved handoff creates one child task with idempotency key `orbit-handoff:<approval-id>` and `depends_on:[parent-task-id]`. It stays queued while the global scheduler pause is active; the approval endpoint does not run the scheduler.
- STOP ALL remains authoritative for task execution. No customer messaging or external provider is part of a handoff.
