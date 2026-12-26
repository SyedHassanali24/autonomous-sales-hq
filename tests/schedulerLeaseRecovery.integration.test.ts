import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import salesWorker from '../src/worker/index';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const server = createTestServer({
  workers: [{
    projectDir: './',
    // This suite always uses an isolated local D1 database, never a remote binding.
    envOverrides: { DB: bindings.d1({ name: 'sales-hq-scheduler-lease-recovery-test' }) },
  }],
});
const worker = server.getWorker<typeof import('../cloudflare.config.ts')>();

let db: D1Database;

async function invokeScheduler(scheduledAt: string): Promise<void> {
  const env = await worker.getEnv();
  let scheduledWork: Promise<unknown> | undefined;
  const executionContext = {
    waitUntil(promise: Promise<unknown>) {
      scheduledWork = Promise.resolve(promise);
    },
  } as unknown as ExecutionContext;

  await salesWorker.scheduled(
    { scheduledTime: Date.parse(scheduledAt), cron: '*/15 * * * *' },
    env as Parameters<typeof salesWorker.scheduled>[1],
    executionContext,
  );

  if (!scheduledWork) throw new Error('The Worker did not register its scheduled execution.');
  await scheduledWork;
}

async function insertExpiredTask(input: {
  id: string;
  attempts: number;
  maxAttempts: number;
  leaseUntil: string;
}) {
  await db.batch([
    db.prepare(
      "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,lease_until,attempts,max_attempts,claim_token) VALUES (?, 'agent-scout','scout_source_readiness_digest','running',10,'{}',?, '2026-12-19T10:00:00.000Z',?,?,?,?)",
    ).bind(
      input.id,
      input.id + '-idempotency',
      input.leaseUntil,
      input.attempts,
      input.maxAttempts,
      input.id + '-claim',
    ),
    db.prepare(
      "INSERT INTO agent_runs(id,agent_id,task_id,status,summary) VALUES (?, 'agent-scout', ?, 'running', 'Integration-test running claim.')",
    ).bind(input.id + '-run', input.id),
  ]);
}

describe('Worker scheduled() D1 lease recovery integration', () => {
  beforeAll(async () => {
    await server.listen();
  });

  beforeEach(async () => {
    await worker.applyD1Migrations('DB', { dir: 'database/migrations' });
    const env = await worker.getEnv();
    db = env.DB;
    // Keep the scheduler running for the test, but leave all agents disabled so
    // this suite exercises lease reconciliation only—not task execution.
    await db.prepare(
      "INSERT INTO workspace_settings(setting_key,value_json) VALUES ('agents_globally_paused','false') ON CONFLICT(setting_key) DO UPDATE SET value_json='false'",
    ).run();
    await db.prepare("UPDATE agents SET enabled=0,status='paused'").run();
  });

  afterEach(async () => {
    await server.reset();
  });

  afterAll(async () => {
    await server.close();
  });

  it('does not enqueue a daily task from a stale schedule snapshot after the Owner changes it', async () => {
    const agentId='agent-scout';
    const originalSchedule=JSON.stringify({mode:'dry_run',wake_time:'06:00'});
    const changedSchedule=JSON.stringify({mode:'dry_run',wake_time:'23:59'});
    await db.prepare(
      "UPDATE agents SET enabled=1,status='dry_run',timezone='Asia/Karachi',schedule_json=? WHERE id=?",
    ).bind(originalSchedule,agentId).run();

    const snapshot=await db.prepare(
      'SELECT id,role,timezone,schedule_json FROM agents WHERE id=?',
    ).bind(agentId).first<{id:string;role:string;timezone:string;schedule_json:string}>();
    expect(snapshot).toMatchObject({id:agentId,role:'lead_discovery',timezone:'Asia/Karachi',schedule_json:originalSchedule});
    if(!snapshot) throw new Error('Expected seeded lead-discovery agent.');

    // Simulate the Owner editing the wake time after the scheduler read its row.
    await db.prepare('UPDATE agents SET schedule_json=? WHERE id=?')
      .bind(changedSchedule,agentId).run();

    const staleInsert=await db.prepare(
      "INSERT OR IGNORE INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) " +
      "SELECT ?,?,?, 'queued',50,?,?,?,3 " +
      "WHERE EXISTS (SELECT 1 FROM workspace_settings WHERE setting_key='agents_globally_paused' AND value_json='false') " +
      "AND EXISTS (SELECT 1 FROM agents WHERE id=? AND enabled=1 AND status='dry_run' AND role=? AND timezone IS ? AND schedule_json IS ?)",
    ).bind(
      'stale-daily-schedule-task',
      snapshot.id,
      'scout_source_readiness_digest',
      JSON.stringify({source:'daily_schedule',local_date:'2026-12-19',wake_time:'06:00',timezone:snapshot.timezone,agent_role:snapshot.role}),
      'stale-daily-schedule-idempotency',
      '2026-12-19T12:00:00.000Z',
      snapshot.id,
      snapshot.role,
      snapshot.timezone,
      snapshot.schedule_json,
    ).run();

    expect(staleInsert.meta?.changes).toBe(0);
    const persisted=await db.prepare(
      "SELECT COUNT(*) AS total FROM tasks WHERE id='stale-daily-schedule-task' OR idempotency_key='stale-daily-schedule-idempotency'",
    ).first<{total:number}>();
    expect(persisted?.total).toBe(0);
    const current=await db.prepare('SELECT schedule_json FROM agents WHERE id=?')
      .bind(agentId).first<{schedule_json:string}>();
    expect(current?.schedule_json).toBe(changedSchedule);
  });

  it('requeues an expired lease with bounded backoff and reconciles its running history', async () => {
    const scheduledAt = '2026-12-19T12:00:00.000Z';
    await insertExpiredTask({
      id: 'lease-retryable',
      attempts: 1,
      maxAttempts: 3,
      leaseUntil: '2026-12-19T11:59:59.999Z',
    });

    await invokeScheduler(scheduledAt);

    const task = await db.prepare(
      'SELECT status,run_after,attempts,claim_token,lease_until,last_error_code,completed_at FROM tasks WHERE id=?',
    ).bind('lease-retryable').first<{
      status: string; run_after: string; attempts: number; claim_token: string | null;
      lease_until: string | null; last_error_code: string | null; completed_at: string | null;
    }>();
    const run = await db.prepare(
      'SELECT status,error_code,summary,finished_at FROM agent_runs WHERE task_id=?',
    ).bind('lease-retryable').first<{
      status: string; error_code: string | null; summary: string; finished_at: string | null;
    }>();

    expect(task).toEqual({
      status: 'queued',
      run_after: '2026-12-19T12:05:00.000Z',
      attempts: 1,
      claim_token: null,
      lease_until: null,
      last_error_code: 'LEASE_EXPIRED',
      completed_at: null,
    });
    expect(run).toMatchObject({
      status: 'failed',
      error_code: 'LEASE_EXPIRED',
      summary: 'Task lease expired; task requeued for retry.',
      finished_at: scheduledAt,
    });
  });

  it('marks a task failed at the retry limit, including a lease expiring exactly at the scheduler time', async () => {
    const scheduledAt = '2026-12-19T12:00:00.000Z';
    await insertExpiredTask({
      id: 'lease-exhausted',
      attempts: 3,
      maxAttempts: 3,
      // The production query intentionally treats lease_until <= now as expired.
      leaseUntil: scheduledAt,
    });

    await invokeScheduler(scheduledAt);

    const task = await db.prepare(
      'SELECT status,run_after,attempts,claim_token,lease_until,last_error_code,completed_at FROM tasks WHERE id=?',
    ).bind('lease-exhausted').first<{
      status: string; run_after: string; attempts: number; claim_token: string | null;
      lease_until: string | null; last_error_code: string | null; completed_at: string | null;
    }>();
    const run = await db.prepare(
      'SELECT status,error_code,summary,finished_at FROM agent_runs WHERE task_id=?',
    ).bind('lease-exhausted').first<{
      status: string; error_code: string | null; summary: string; finished_at: string | null;
    }>();

    expect(task).toEqual({
      status: 'failed',
      run_after: scheduledAt,
      attempts: 3,
      claim_token: null,
      lease_until: null,
      last_error_code: 'LEASE_EXPIRED',
      completed_at: scheduledAt,
    });
    expect(run).toMatchObject({
      status: 'failed',
      error_code: 'LEASE_EXPIRED',
      summary: 'Task lease expired and retry limit was exhausted.',
      finished_at: scheduledAt,
    });
  });

  it('recovers successive crashed claims with increasing backoff and exhausts exactly at max_attempts', async () => {
    await insertExpiredTask({
      id: 'lease-repeated',
      attempts: 1,
      maxAttempts: 3,
      leaseUntil: '2026-12-19T11:59:59.999Z',
    });

    // First crashed claim: attempt 1 expires and is requeued for +5 minutes.
    await invokeScheduler('2026-12-19T12:00:00.000Z');
    let task = await db.prepare(
      'SELECT status,run_after,attempts,last_error_code FROM tasks WHERE id=?',
    ).bind('lease-repeated').first<{
      status: string; run_after: string; attempts: number; last_error_code: string | null;
    }>();
    expect(task).toEqual({
      status: 'queued',
      run_after: '2026-12-19T12:05:00.000Z',
      attempts: 1,
      last_error_code: 'LEASE_EXPIRED',
    });

    // Simulate the scheduler's persisted claim followed by a process crash:
    // claim_token/lease/attempts are committed, but no completion is recorded.
    const secondClaim = await db.prepare(
      "UPDATE tasks SET status='running',claim_token=?,lease_until=?,attempts=attempts+1 WHERE id=? AND status='queued' AND run_after<=?",
    ).bind(
      'lease-repeated-claim-2',
      '2026-12-19T12:06:00.000Z',
      'lease-repeated',
      '2026-12-19T12:05:00.000Z',
    ).run();
    expect(secondClaim.meta?.changes).toBe(1);
    await db.prepare(
      "INSERT INTO agent_runs(id,agent_id,task_id,status,summary) VALUES ('lease-repeated-run-2','agent-scout','lease-repeated','running','Second claimed attempt; simulated process crash.')",
    ).run();

    // Second crashed claim: attempt 2 expires and is requeued for +10 minutes.
    await invokeScheduler('2026-12-19T12:06:00.000Z');
    task = await db.prepare(
      'SELECT status,run_after,attempts,last_error_code FROM tasks WHERE id=?',
    ).bind('lease-repeated').first<{
      status: string; run_after: string; attempts: number; last_error_code: string | null;
    }>();
    expect(task).toEqual({
      status: 'queued',
      run_after: '2026-12-19T12:16:00.000Z',
      attempts: 2,
      last_error_code: 'LEASE_EXPIRED',
    });

    const thirdClaim = await db.prepare(
      "UPDATE tasks SET status='running',claim_token=?,lease_until=?,attempts=attempts+1 WHERE id=? AND status='queued' AND run_after<=?",
    ).bind(
      'lease-repeated-claim-3',
      '2026-12-19T12:17:00.000Z',
      'lease-repeated',
      '2026-12-19T12:16:00.000Z',
    ).run();
    expect(thirdClaim.meta?.changes).toBe(1);
    await db.prepare(
      "INSERT INTO agent_runs(id,agent_id,task_id,status,summary) VALUES ('lease-repeated-run-3','agent-scout','lease-repeated','running','Third claimed attempt; simulated process crash.')",
    ).run();

    // Attempt 3 reaches max_attempts: no fourth execution is queued.
    await invokeScheduler('2026-12-19T12:17:00.000Z');
    task = await db.prepare(
      'SELECT status,run_after,attempts,claim_token,lease_until,last_error_code,completed_at FROM tasks WHERE id=?',
    ).bind('lease-repeated').first<{
      status: string; run_after: string; attempts: number; claim_token: string | null;
      lease_until: string | null; last_error_code: string | null; completed_at: string | null;
    }>();
    const runs = await db.prepare(
      'SELECT status,error_code,summary,finished_at FROM agent_runs WHERE task_id=? ORDER BY id',
    ).bind('lease-repeated').all<{
      status: string; error_code: string | null; summary: string; finished_at: string | null;
    }>();

    expect(task).toEqual({
      status: 'failed',
      run_after: '2026-12-19T12:17:00.000Z',
      attempts: 3,
      claim_token: null,
      lease_until: null,
      last_error_code: 'LEASE_EXPIRED',
      completed_at: '2026-12-19T12:17:00.000Z',
    });
    expect(runs.results).toHaveLength(3);
    expect(runs.results?.map((run) => run.summary)).toEqual([
      'Task lease expired; task requeued for retry.',
      'Task lease expired; task requeued for retry.',
      'Task lease expired and retry limit was exhausted.',
    ]);
    expect(runs.results).toEqual(expect.arrayContaining([
      expect.objectContaining({ status: 'failed', error_code: 'LEASE_EXPIRED' }),
      expect.objectContaining({ status: 'failed', error_code: 'LEASE_EXPIRED' }),
      expect.objectContaining({ status: 'failed', error_code: 'LEASE_EXPIRED' }),
    ]));
  });

  it('recovers a running task with a missing lease instead of leaving it stuck forever', async () => {
    const scheduledAt = '2026-12-19T12:00:00.000Z';
    await db.batch([
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,lease_until,attempts,max_attempts,claim_token) VALUES ('lease-missing','agent-scout','scout_source_readiness_digest','running',10,'{}','lease-missing-idempotency','2026-12-19T10:00:00.000Z',NULL,1,3,NULL)",
      ),
      db.prepare(
        "INSERT INTO agent_runs(id,agent_id,task_id,status,summary) VALUES ('lease-missing-run','agent-scout','lease-missing','running','Orphaned running task with no lease.')",
      ),
    ]);

    await invokeScheduler(scheduledAt);

    const task = await db.prepare(
      'SELECT status,run_after,attempts,claim_token,lease_until,last_error_code,completed_at FROM tasks WHERE id=?',
    ).bind('lease-missing').first<{
      status: string; run_after: string; attempts: number; claim_token: string | null;
      lease_until: string | null; last_error_code: string | null; completed_at: string | null;
    }>();
    const run = await db.prepare(
      'SELECT status,error_code,summary,finished_at FROM agent_runs WHERE task_id=?',
    ).bind('lease-missing').first<{
      status: string; error_code: string | null; summary: string; finished_at: string | null;
    }>();

    expect(task).toEqual({
      status: 'queued',
      run_after: '2026-12-19T12:05:00.000Z',
      attempts: 1,
      claim_token: null,
      lease_until: null,
      last_error_code: 'LEASE_EXPIRED',
      completed_at: null,
    });
    expect(run).toMatchObject({
      status: 'failed',
      error_code: 'LEASE_EXPIRED',
      summary: 'Task lease expired; task requeued for retry.',
      finished_at: scheduledAt,
    });
  });

  it('leaves a lease that has not expired untouched', async () => {
    const scheduledAt = '2026-12-19T12:00:00.000Z';
    await insertExpiredTask({
      id: 'lease-still-live',
      attempts: 1,
      maxAttempts: 3,
      leaseUntil: '2026-12-19T12:00:00.001Z',
    });

    await invokeScheduler(scheduledAt);

    const task = await db.prepare(
      'SELECT status,attempts,claim_token,lease_until,last_error_code,completed_at FROM tasks WHERE id=?',
    ).bind('lease-still-live').first<{
      status: string; attempts: number; claim_token: string | null; lease_until: string | null;
      last_error_code: string | null; completed_at: string | null;
    }>();
    const run = await db.prepare(
      'SELECT status,error_code,finished_at FROM agent_runs WHERE task_id=?',
    ).bind('lease-still-live').first<{
      status: string; error_code: string | null; finished_at: string | null;
    }>();

    expect(task).toEqual({
      status: 'running',
      attempts: 1,
      claim_token: 'lease-still-live-claim',
      lease_until: '2026-12-19T12:00:00.001Z',
      last_error_code: null,
      completed_at: null,
    });
    expect(run).toEqual({ status: 'running', error_code: null, finished_at: null });
  });
});
