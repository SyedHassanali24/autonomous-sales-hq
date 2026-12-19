# Agent Runbook

Every role begins disabled. The scheduler uses one bounded task engine; it does not run ten always-on AI processes. The current role-aware handlers are internal-only and do not call an AI model, browse external websites, discover prospects, send customer messages, negotiate, or process payments.

## Role-aware internal tasks in the integrated draft

| Agent | Role | Bounded internal task | What it does not do |
|---|---|---|---|
| ORBIT | Central manager | `orbit_queue_audit`: read-only queue, lease, pause and role/task consistency audit | Does not orchestrate, claim, enqueue, retry, repair, cancel or hand off work |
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

## Deferred capabilities

Approved-source discovery, website research, live scoring, AI-generated content, inbox integrations, outbound messaging, quote delivery and customer onboarding remain separate work and approval stages. No provider, paid storage or paid proxy is assumed. Public contact details never imply permission to contact.
