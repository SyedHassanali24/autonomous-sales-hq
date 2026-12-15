# Agent Runbook

Every role begins disabled. All current scheduler executions are dry-run only. No agent currently performs discovery, AI generation, outbound messaging, client negotiation or payment actions.

| Agent | Role | Current dry-run behavior |
|---|---|---|
| ORBIT | Central manager | Verifies scheduled task dispatch flow |
| SCOUT | Lead scout | Internal heartbeat only; no source access |
| LENS | Research | Internal heartbeat only; no website fetch |
| SIGNAL | Qualification | Internal heartbeat only; no lead scoring job |
| ECHO | Outreach | Internal heartbeat only; no message draft/send |
| RELAY | Conversations | Internal heartbeat only; no inbox access |
| CLOSER | Sales support | Internal heartbeat only; no customer response |
| PULSE | Follow-up | Internal heartbeat only; no follow-up scheduling |
| STUDIO | Proposals | Internal heartbeat only; no quote or send |
| BEACON | Analytics | Internal heartbeat only; no reports beyond scheduler log |

## Task contract
- Only `task_type=dry_run` is executable in Phase 4.
- Every task has a unique idempotency key and bounded attempt count.
- Tasks are claimed with a random claim token and two-minute lease.
- Retry delay is bounded and the attempt limit defaults to three.
- Task output records `ai_calls=0`, `lead_discovery=not_run`, and `outbound_messages=0`.

## Schedule
- One Cron wake-up every 15 minutes in UTC.
- Per-agent wake time is stored in `schedule_json` and interpreted in the agent's IANA timezone.
- Default timezone: Asia/Karachi. Default wake time: 09:00.
- A daily idempotency key ensures at most one scheduled dry-run per agent per local date.

## Controls
- Owner can enable or pause one agent and configure its wake time.
- Global STOP ALL disables every agent and cancels queued/running tasks.
- Resume only removes the global pause; it does not re-enable agents.
- No outbound work is allowed while global outbound pause is true.

## Next agent capability phases
Discovery adapters, website research, scoring jobs, message drafts and inbound conversations must be built as separate task types with their own policy checks and human approvals. Do not change the scheduler to process arbitrary task types.