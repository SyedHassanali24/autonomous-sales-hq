# Phase 4 — Agent Scheduler and Task Engine

## Operating model

One Cloudflare Cron Trigger wakes every 15 minutes (UTC). It checks agent schedules using each agent's saved IANA timezone and wake time. The default timezone is Asia/Karachi and the default wake time is 09:00. Because the Cron tick is every 15 minutes, a scheduled dry-run executes on the first tick at or after the configured local wake time.

## Safety defaults
- A dedicated workspace setting `agents_globally_paused` defaults to true.
- All ten seeded agents remain disabled and status `paused`.
- When enabled, an agent runs only in `dry_run` mode.
- The scheduler only claims `task_type='dry_run'` tasks.
- A dry-run performs an internal heartbeat only: no AI model calls, public website requests, lead discovery, emails, WhatsApp messages or customer contact.
- `outbound_globally_paused` remains independently true.
- The owner is the only role allowed to enable/disable agents, change wake times, run-now, resume or STOP ALL.

## Daily task creation

For each enabled dry-run agent whose local wake time has passed, the scheduler inserts one task with idempotency key `daily-dry-run:<agent-id>:<local-date>`. The tasks table's unique idempotency key prevents duplicate daily jobs even when several Cron invocations happen after the wake time.

Manual Run Now uses a minute-scoped idempotency key and creates a bounded dry-run task. It is processed on the next 15-minute Cron invocation.

## Task lifecycle

`queued → running → succeeded`

Failures requeue with a bounded exponential backoff of 5, 10, 20, 40 and then 60 minutes maximum. The default attempt ceiling is three. A two-minute lease is stored when a task is claimed. If the Worker invocation is interrupted, the next scheduler tick recovers the expired lease and either requeues within the retry ceiling or marks the task failed.

Claiming is guarded by a random claim token and a single conditional database update. A worker can only complete a task that still has its claim token and remains in running state. The D1 task idempotency key prevents duplicate creation.

## Global STOP ALL

STOP ALL sets `agents_globally_paused=true`, disables every agent, and cancels all queued/running tasks. Resume sets the global scheduler pause to false but leaves every agent individually disabled; the owner must explicitly enable the required dry-run agents again.

## API surface

- `GET /agents` — agent roster and saved schedules.
- `PATCH /agents/:id` — owner-only enable/pause, wake time and timezone; mode remains dry-run only.
- `GET /tasks` — recent task history.
- `POST /agents/:id/run-now` — owner-only manual dry-run task.
- `POST /tasks/:id/cancel` — owner-only cancel queued task.
- `GET /scheduler/status` — global pause and task counts.
- `POST /scheduler/stop-all` and `/scheduler/resume` — owner-only emergency controls.

## Cloudflare runtime considerations

The design intentionally uses one Cron trigger and short D1 operations. It does not use an always-on process, paid queues or long-running AI jobs. Cloudflare Cron timestamps are UTC; local wake times are computed using `Intl.DateTimeFormat` and an IANA timezone. Future research/AI work must be split into separately bounded tasks and must not be placed in the dry-run worker.