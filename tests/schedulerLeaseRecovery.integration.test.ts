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
