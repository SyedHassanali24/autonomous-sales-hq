# Live Agent Office — visual status layer

Requested by the workspace owner on 16 December 2026.

## What the screen shows

- One shared office floor containing the ten existing named agent roles.
- A distinct, consistent accent colour for each role, with a dedicated desk and status.
- A central shared work table and a status marker for each desk.
- Read-only agent/task/scheduler refresh every five seconds while the AI Agents screen is open.
- The live badge changes to `SYNC STALE` when no successful snapshot has arrived within 15 seconds, or the saved timestamp is missing/invalid.
- An initials marker travels from the desk toward the shared table only when the scheduler returns a persisted `running` task that is allowed for that specific role and the global pause is off.
- The supported role-specific internal task types are `beacon_snapshot`, `pulse_digest`, `closer_digest`, `relay_handover_digest`, `signal_review_digest`, `studio_readiness_digest`, `scout_source_readiness_digest`, `lens_evidence_digest`, `echo_draft_digest`, and `orbit_queue_audit`.
- A `dry_run` heartbeat is labelled HEARTBEAT and remains stationary. Queued tasks do not animate. A queued or running task that does not match its agent's assigned role is marked BLOCKED and remains stationary.

## What it does not do

- It does not create an eleventh AI agent or add an AI provider.
- It does not enable any of the ten existing roles.
- It does not enqueue, execute, retry, or cancel tasks.
- It does not call websites, search directories, contact prospects, send emails or WhatsApp messages, create or send proposals, process payments, or record sales.
- It does not animate no-op dry-run heartbeats, unknown task types or role/task mismatches, or invent motion to imply that a paused role is working.

The office floor visualizes persisted scheduler state; it is not a simulation of customer-facing work. The UI independently checks each task against the assigned role before showing WORKING; mismatches fail closed as BLOCKED. Unit tests cover every role/task pair, unknown task types and wrong-role running/queued tasks. The ten role-specific handlers are bounded internal tasks only. They use the existing role-to-task allowlist and do not call an AI model or an external provider. ECHO prepares an internal-only draft for human review under its evidence and permission gates; it does not send or queue a message. ORBIT audits the queue but does not orchestrate or hand off tasks.

STOP ALL takes precedence: when the global pause is on, every role is displayed as paused and stationary. The existing task history remains the source of task detail. Production roles remain individually disabled unless the owner separately changes their state.

## Release note

This is a UI and internal-task capability addition to draft PR #30. It must pass repository CI and the separate owner-only Preview/browser QA gates. It is not a production deployment or authorization to activate agents.

## Accessibility and live announcements

- The left and right desk columns are separately labelled lists. Each desk remains a list item with its agent name and current status in the accessible name/content.
- The shared work table is a separately labelled group inside the named shared office floor.
- The full floor is deliberately not an `aria-live` region. A five-second data refresh must not repeatedly announce the entire office to screen-reader users.
- Only the short sync badge uses a polite, atomic live announcement when its state changes between `LIVE` and `SYNC STALE`; it does not announce the timestamp every five seconds.
- Per-agent status labels remain available during normal screen-reader navigation without being placed inside a continuously announced region.
