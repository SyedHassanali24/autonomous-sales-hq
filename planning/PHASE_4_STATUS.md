# Phase 4 implementation status

## Implemented in source
- One Worker Cron trigger every 15 minutes (UTC).
- Per-agent wake time with IANA timezone; default Asia/Karachi 09:00.
- Owner-only agent enable/pause and schedule API; mode is hard-limited to dry-run.
- Daily task idempotency key per agent and local date.
- Manual Run Now with minute-scoped idempotency key.
- Task claim token and two-minute lease.
- Bounded attempt count and exponential retry backoff.
- Expired lease recovery and agent run logs.
- Owner-only global STOP ALL and Resume controls.
- Scheduler status and task history APIs.
- Dashboard Agent Schedules console with run-now, pause, task history and global control.
- Only `dry_run` tasks are executable. No AI, lead discovery, public-site access, email, WhatsApp or customer contact.

## Safety defaults
- All agents disabled.
- `agents_globally_paused=true` by migration 0006.
- `outbound_globally_paused=true` remains separately enabled.
- Resume scheduler does not enable any agent.

## Verification gates
- Migration 0006 still needs to be applied to D1 after latest CI passes.
- Cron executes only after Worker is deployed; no Worker deployment yet.
- Live dry-run execution has not been run because the Worker is not deployed.
- Latest source changes need a green GitHub Actions check before database migration is applied.

## Next
1. Verify CI for scheduler + Agent Control dashboard.
2. Apply migration 0006 and verify the global scheduler pause is true.
3. Add GitHub Cloudflare token secret and deploy Worker manually.
4. Protect Worker with Access; owner sign-in and bootstrap.
5. Enable one agent in dry-run mode, run a task and verify a successful run log.
6. Only after that begin Phase 5 approved lead discovery design.