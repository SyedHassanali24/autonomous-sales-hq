# Live Agent Office — visual status layer

Requested by the workspace owner on 16 December 2026.

## What the screen shows

- One shared office floor containing the ten existing named agent roles.
- A distinct, consistent accent colour for each role.
- A central shared work table and a status marker for each desk.
- Read-only status refresh every five seconds while the AI Agents screen is open.
- An initials marker travels from the station toward the shared table only when the scheduler returns a persisted `running` BEACON or PULSE role-specific task. A `dry_run` heartbeat is labelled HEARTBEAT and remains stationary.

## What it does not do

- It does not create an eleventh AI agent or add an AI provider.
- It does not enable any of the ten existing roles.
- It does not enqueue, execute, retry, or cancel tasks.
- It does not call websites, search directories, contact prospects, send emails or WhatsApp messages, create proposals, or record sales.
- It does not animate no-op dry-run heartbeats or invent motion to imply that a paused role is working.

The office floor is a visualization of stored scheduler state. Only the two implemented role-specific read-only handlers (BEACON and PULSE) qualify as moving work; the other roles remain dry-run-only. STOP ALL takes precedence: when the global pause is on, every role is displayed as paused and stationary. The existing task history remains the source of task detail.

## Release note

This is a UI-only addition to draft PR #30. It must pass the repository CI and the existing owner-only Preview/browser QA gates. It is not a production deployment or an operational-agent release.
