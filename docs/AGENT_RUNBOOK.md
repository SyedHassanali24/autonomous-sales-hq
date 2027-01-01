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

## Contact suppression capture and ECHO draft exclusion — implemented in draft PR #30

The workspace-wide `suppression_list` is now an active ECHO draft-eligibility control. It remains separate from outbound delivery: ECHO still creates internal drafts only and has no send/queue provider.

### Fingerprint contract

- Version 1 fingerprints are SHA-256 digests over a namespaced, channel-specific canonical value.
- Email uses NFKC normalization, trim and lowercase; WhatsApp/phone use digits-only recipient normalization and remain separate channel scopes; website chat uses the stable CRM contact ID.
- Raw email/phone values are not written to `suppression_list`. A hash is **not encryption or anonymization**; treat fingerprints as pseudonymous personal data, restrict access, and do not export or expose them unnecessarily.
- A missing or invalid recipient value, or unavailable digest operation, fails closed and prevents the draft from being prepared.

### Owner-managed controls

- `GET /crm/suppressions`: Owner/Admin can read up to 100 suppression summaries, with available CRM contact/business labels and channel/reason metadata. The response contains fingerprints, not raw recipient values. The Compliance panel shows the list; the business profile provides the Owner-only record form.
- `POST /crm/contacts/:contactId/suppression`: Owner-only. Requires an exact supported channel, a reason code and a safe evidence reference. It derives the fingerprint server-side, inserts one unique contact/channel entry, and writes `contact_suppression_added` to the audit log. Duplicate requests return the existing entry and do not create a second audit event.
- `DELETE /crm/suppressions/:id`: Owner-only. Requires an explicit removal reason and a safe evidence reference. It removes only that entry and writes `contact_suppression_removed` with the prior channel/fingerprint/reason and removal evidence. There is no bulk-clear endpoint and no silent cleanup on contact/business deletion.

### ECHO behavior

- Manual `GET /crm/messages/:messageId/echo-draft` returns `CONTACT_CHANNEL_SUPPRESSED` when the current recipient/channel fingerprint is in the workspace suppression list.
- Scheduled `echo_draft_digest` excludes suppressed candidates and also withholds candidates whose fingerprint cannot be generated. The candidate set is capped at ten; each fingerprint is checked against the indexed unique `(contact_fingerprint, channel)` key, rather than loading the complete workspace suppression table.
- The match is exact-channel: a WhatsApp suppression does not silently suppress email or phone, and a website-chat suppression is tied to that CRM contact identity.
- Regression coverage verifies email/phone normalization, channel separation, fail-closed invalid inputs, no raw contact value in the suppression row, Owner-only writes, Admin read-only access, duplicate prevention, explicit evidence-backed removal, add/remove audit rows and ECHO draft blocking. An isolated D1 integration test invokes the actual Worker `scheduled()` entrypoint with one suppressed and one allowed inbound request; only the allowed draft is retained and outbound message count remains zero.

### Still required before any future outbound sender

Do not enable or add an outbound sender on the strength of the draft gate. Before any outbound capability can be considered, the implementation must:
- Capture opt-outs from each supported real channel and retain the corresponding source/evidence reference.
- Recheck current permission, revocation/expiry, suppression entry, channel, purpose, global outbound pause and Owner approval immediately before sending; the final gate must be race-safe/atomic with the send-queue transition.
- Add tests for opt-out after draft creation, concurrent opt-out versus queue attempt, withdrawn/expired permission, global pause and audit evidence for every supported outbound channel.
- Complete a separate privacy/retention review for the workspace suppression store before any bulk-clear or deletion feature is offered.

Until a separately approved sender and atomic send-time gate exist, ECHO remains internal-only, no message is sent or queued, and outbound remains paused.

## Deferred capabilities

Approved-source discovery, website research, live scoring, AI-generated content, inbox integrations, outbound messaging, quote delivery and customer onboarding remain separate work and approval stages. No provider, paid storage or paid proxy is assumed. Public contact details never imply permission to contact.


## ORBIT owner-approved handoffs

- `GET /approvals` returns sanitized ORBIT handoff approval summaries to Owner/Admin; raw draft JSON and task inputs are never returned.
- `POST /tasks/:id/handoff-proposals` is Owner-only and accepts only a target agent ID. The parent must already be `succeeded`; the target must map to a bounded non-heartbeat internal task other than ORBIT. One pending/approved handoff per parent/target pair is allowed.
- A proposal writes only an `approvals` row and an audit event. It does **not** create a task, enable an agent, resume the scheduler, call a provider or contact a customer.
- `POST /approvals/:id/decision` is Owner-only. Reject records the decision and audit event without creating a task. Approve revalidates the succeeded parent, exact role-to-task map, target agent `enabled=1` and `status='dry_run'`, and requires `outbound_globally_paused=true`.
- An approved handoff creates one child task with idempotency key `orbit-handoff:<approval-id>` and `depends_on:[parent-task-id]`. It stays queued while the global scheduler pause is active; the approval endpoint does not run the scheduler.
- STOP ALL remains authoritative for task execution. No customer messaging or external provider is part of a handoff.
