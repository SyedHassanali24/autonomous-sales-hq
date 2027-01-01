# Phase 4 — Agent Scheduler and Task Engine

## Operating model

A single Cloudflare Cron Trigger wakes every 15 minutes (UTC). For each enabled agent in `dry_run` status, the scheduler checks the saved IANA timezone and wake time. The default timezone is `Asia/Karachi`; the default wake time is 09:00. A daily task is created on the first Cron tick at or after the configured local wake time.

Production has the 15-minute Cron trigger. Preview deliberately has no scheduled trigger (`triggers: isPreview ? [] : [...]` in `cloudflare.config.ts`), so a Preview deployment does not automatically drain queued tasks. The Owner-only `POST /scheduler/preview/beacon/run-once` route provides a deliberately narrow Preview execution path: it is unavailable outside Preview, requires outbound to remain globally paused, requires BEACON to be the only enabled agent in `dry_run`, inserts one audited `beacon_snapshot` task, and invokes the existing scheduler scoped to that agent. It does not create daily tasks or claim work for another agent. The ordinary Preview `Run Now` route still only enqueues work. Local integration tests invoke `scheduled()` against an isolated local D1 database; that is not proof of a deployed Preview or Production scheduler run.

## Current safety defaults

- `agents_globally_paused` defaults to `true`; all ten seeded agents start disabled and paused.
- When the owner enables an agent, its execution status remains `dry_run`; there is no live/production agent mode.
- `outbound_globally_paused` remains independently true.
- The only scheduler-eligible agents are enabled agents with status `dry_run`, and every task is checked against a fail-closed role-to-task allowlist.
- The owner is the only role allowed to enable/disable agents, change wake times, run-now, resume, or invoke STOP ALL.
- No task handler calls an AI model or sends a customer-facing message. ECHO produces an internal deterministic draft digest only; RELAY creates an internal handover digest only.

## Role-specific internal handlers

| Agent | Role | Scheduled task | Current bounded behavior |
|---|---|---|---|
| ORBIT | `manager` | `orbit_queue_audit` | Scheduled queue audit is read-only. Separate Owner-only endpoints support a one-step, approval-gated internal handoff from a succeeded parent; no autonomous planning or task chaining. |
| SCOUT | `lead_discovery` | `scout_source_readiness_digest` | Checks saved Source Registry readiness; no external source fetch or discovery. |
| LENS | `research` | `lens_evidence_digest` | Audits saved evidence; no website fetch or rescore. |
| SIGNAL | `qualification` | `signal_review_digest` | Checks stored score consistency and evidence completeness; no autonomous rescore. |
| ECHO | `outreach` | `echo_draft_digest` | Prepares deterministic internal-only drafts; does not send or queue messages. |
| RELAY | `conversations` | `relay_handover_digest` | Surfaces the latest saved inbound message for human review; does not respond. |
| CLOSER | `sales_support` | `closer_digest` | Summarizes saved discovery facts; does not create proposals or contact customers. |
| PULSE | `follow_up` | `pulse_digest` | Read-only summary of recorded follow-up dates; latest discovery per business is selected with a deterministic ID tie-break. No reminder rows or notifications. |
| STUDIO | `proposals` | `studio_readiness_digest` | Checks explicit proposal-request readiness; does not create or send a proposal. |
| BEACON | `analytics` | `beacon_snapshot` | Read-only workspace/funnel snapshot. |

A generic `dry_run` task remains a bounded internal heartbeat for compatibility. Unknown role/task combinations fail closed.

## Daily task creation and Run Now

For each enabled dry-run agent whose local wake time has passed, the scheduler selects the task type mapped to that agent's role and inserts one task with idempotency key `daily-<task-type>:<agent-id>:<local-date>`. The unique idempotency key prevents duplicate daily tasks across repeated Cron ticks.

Owner-only `POST /agents/:id/run-now` creates a role-mapped internal task with a minute-scoped idempotency key. In Production it is processed by the next 15-minute Cron tick. In Preview, no Cron trigger is attached, so enqueueing does not imply execution.

## Task dependencies

`input_json` must be valid JSON whose top level is an object. A task may omit `depends_on` to declare no prerequisites. When present, `depends_on` must be an array of at most ten task IDs. Every entry must be a non-empty string, already trimmed, and no longer than 128 characters.

A task is claimable only when every declared prerequisite exists in the same D1 task table and has status `succeeded`. Missing, queued, running, failed, cancelled, self-referential, and circular prerequisites therefore remain unsatisfied and the dependent task stays queued without consuming an attempt. Malformed declarations also fail closed and are not executed.

The dependency predicate is enforced in the atomic task-claim update and checked again immediately before an `agent_runs` row is started. This closes the gap between initial claim and handler execution. A blocked dependency does not auto-cancel or auto-repair the task; an owner-facing diagnostic/recovery workflow remains future work.

## Task lifecycle and bounded execution

`queued → running → succeeded`

Failures requeue with bounded exponential backoff of 5, 10, 20, 40, then at most 60 minutes. The default attempt ceiling is three. A two-minute lease is stored when a task is claimed. If a Worker invocation is interrupted, a later scheduler tick recovers the expired lease and either requeues within the retry ceiling or marks the task failed.

The scheduler claims one task at a time and processes at most two tasks per Cron invocation. Sequential claiming prevents a second task's lease from being consumed while it waits behind the first task. A task can be completed only while its claim token still matches and its state remains `running`.

## Global STOP ALL

STOP ALL sets `agents_globally_paused=true`, disables every agent, cancels all queued/running tasks, clears their claims and leases, and marks active run history cancelled. Resume sets the global scheduler pause to false but leaves every agent individually disabled; the owner must explicitly enable the required dry-run agents again.

## API surface

- `GET /agents` — agent roster and saved schedules.
- `PATCH /agents/:id` — owner-only enable/pause and wake time/timezone; execution remains dry-run only.
- `GET /tasks` — recent task history.
- `POST /agents/:id/run-now` — owner-only role-mapped internal task.
- `POST /tasks/:id/cancel` — owner-only cancel queued task.
- `GET /scheduler/status` — global pause and task counts.
- `POST /scheduler/preview/beacon/run-once` — Preview-only Owner execution of one audited BEACON snapshot, guarded by outbound pause and sole-enabled-agent checks.
- `POST /scheduler/stop-all` and `/scheduler/resume` — owner-only emergency controls.

## Verification boundaries

Local integration tests exercise all ten role handlers using isolated local D1 and verify no AI calls, outbound messages, or customer-facing record writes. They also exercise dependency gates. These tests do not establish that integrated Preview is deployed, that browser QA has passed, or that Production agents have executed.

Manual Preview QA still needs owner/non-owner access checks, direct-route authorization, responsive browser checks, keyboard/focus and zoom checks, dashboard regression checks, network review, and a post-interaction Preview D1 audit. Because Preview has no Cron trigger, scheduled execution requires a separately controlled test path before that behavior can be considered Preview-verified.

## ORBIT dependency diagnostics

Owner/admin users can read `GET /agents/orbit/report`. ORBIT inspects the latest queued, running and failed task records and returns dependency blockers without exposing raw task input or changing scheduler state.

The report distinguishes malformed task input, non-object input, non-array `depends_on`, more than ten dependencies, malformed dependency IDs, missing prerequisites, prerequisites still queued/running/failed/cancelled, and self-references. A prerequisite is considered satisfied only at status `succeeded`. Circular task chains remain blocked because every member waits on another non-succeeded member; the report shows each unresolved prerequisite and its current state.

The AI Agents screen presents blocked task counts, invalid declaration counts, task IDs and prerequisite states. This is diagnostic visibility only: it does not retry, edit, cancel, repair or enqueue tasks. Admins may read the report; only the owner retains scheduler controls.


## Owner-approved ORBIT handoff queue

ORBIT does not autonomously create or approve work. The Owner may explicitly propose a handoff from a task that has already succeeded, selecting a mapped internal role (excluding ORBIT and the generic heartbeat). A pending proposal is stored in the existing `approvals` table and audited; no child task is created at proposal time.

Only the Owner can approve or reject. Approval revalidates the source task, target role/task mapping, target agent `enabled=1` and `status='dry_run'`, and requires the workspace-wide outbound pause to remain true. Approval then creates one idempotent child task whose `depends_on` contains the succeeded parent. It cannot run while the global scheduler pause is active. Admin can read approval summaries but cannot propose, approve, reject, enable agents or resume the scheduler. Concurrent duplicate proposals, double approvals, and opposing approve-vs-reject decisions are covered by HTTP/D1 integration tests. A mutual-decision race must finish in exactly one terminal state with a matching audit event; a child task exists only when approval wins.

The decision endpoint never sends a message, creates a proposal for a customer, calls an AI provider, or runs a task. Owner approval is a queue transition only; the regular scheduler still applies global pause, enabled-agent, role allowlist, dependency, claim-token and lease gates.
