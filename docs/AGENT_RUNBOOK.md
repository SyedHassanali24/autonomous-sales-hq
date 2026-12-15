# Agent Runbook

Every agent is initially disabled. An agent run must be a bounded, logged task with an idempotency key, timeout, quota, and explicit result record.

| Agent | Task contract | MVP permission |
|---|---|---|
| ORBIT | Select due tasks and route them to a role | Internal only |
| SCOUT | Create lead candidates with source provenance | Approved sources only |
| LENS | Summarize observable public website/business facts | Read-only |
| SIGNAL | Score leads using versioned deterministic weights | Internal only |
| ECHO | Draft a relevant message tied to a verified finding | Draft only |
| RELAY | Categorize inbound replies and prepare handover | Inbound only |
| CLOSER | Suggest next step and answer from approved service facts | Draft/handover |
| PULSE | Create a follow-up reminder when permission remains valid | No send permission |
| STUDIO | Draft scope and quotation with price-floor checks | Owner approval |
| BEACON | Aggregate funnel metrics and activity | Read-only |

## Task lifecycle

queued → claimed → running → succeeded / failed / waiting_approval / cancelled.

A retried task must reuse its idempotency key. Stale leases are reclaimed with a bounded retry count. Never retry a send blindly; first reconcile provider status to avoid duplicate messages.

## Scheduling

Store the account timezone as Asia/Karachi by default, persist all timestamps in UTC, and display in the owner's configured timezone. Scheduler wakes should be short and should enqueue work rather than doing long research in one invocation.

## Stop controls

Global STOP ALL prevents new outbound work, pauses active campaigns and cancels queued send tasks. Inbound replies and internal reporting may continue. Resume requires an explicit owner action and all current permissions to be checked again.