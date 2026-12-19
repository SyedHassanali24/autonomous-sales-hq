import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import salesWorker from '../src/worker/index';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const server = createTestServer({
  workers: [{
    projectDir: './',
    // Always override the configured binding with a local, isolated D1 database.
    envOverrides: { DB: bindings.d1({ name: 'sales-hq-scheduler-execution-test' }) },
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

describe('Worker scheduled() role-aware task execution integration', () => {
  beforeAll(async () => {
    await server.listen();
  });

  beforeEach(async () => {
    await worker.applyD1Migrations('DB', { dir: 'database/migrations' });
    const env = await worker.getEnv();
    db = env.DB;
    await db.batch([
      db.prepare(
        "INSERT INTO workspace_settings(setting_key,value_json) VALUES ('agents_globally_paused','false') ON CONFLICT(setting_key) DO UPDATE SET value_json='false'",
      ),
      // Enable only two existing internal roles in this isolated test database.
      // Empty schedules prevent daily task creation; only the pre-seeded queue runs.
      db.prepare(
        "UPDATE agents SET enabled=1,status='dry_run',schedule_json='{}' WHERE id IN ('agent-beacon','agent-orbit')",
      ),
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('execute-orbit','agent-orbit','orbit_queue_audit','queued',5,'{}','execute-orbit-idempotency','2026-12-19T11:00:00.000Z',3)",
      ),
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('execute-beacon','agent-beacon','beacon_snapshot','queued',10,'{}','execute-beacon-idempotency','2026-12-19T11:00:00.000Z',3)",
      ),
    ]);
  });

  afterEach(async () => {
    await server.reset();
  });

  afterAll(async () => {
    await server.close();
  });

  it('claims and completes two role-mapped internal tasks sequentially with run-history parity and no outbound side effects', async () => {
    const before = await db.prepare(
      'SELECT (SELECT COUNT(*) FROM messages) AS messages,(SELECT COUNT(*) FROM deals) AS deals,(SELECT COUNT(*) FROM lead_events) AS events,(SELECT COUNT(*) FROM audit_log) AS audits',
    ).first<{messages:number;deals:number;events:number;audits:number}>();

    await invokeScheduler('2026-12-19T12:00:00.000Z');

    const tasks = await db.prepare(
      'SELECT id,task_type,status,attempts,claim_token,lease_until,last_error_code,completed_at,output_json FROM tasks WHERE id IN (?,?) ORDER BY priority ASC',
    ).bind('execute-orbit','execute-beacon').all<{
      id:string;task_type:string;status:string;attempts:number;claim_token:string|null;
      lease_until:string|null;last_error_code:string|null;completed_at:string|null;output_json:string|null;
    }>();

    expect(tasks.results).toHaveLength(2);
    for (const task of tasks.results || []) {
      expect(task.status).toBe('succeeded');
      expect(task.attempts).toBe(1);
      expect(task.claim_token).toBeNull();
      expect(task.lease_until).toBeNull();
      expect(task.last_error_code).toBeNull();
      expect(task.completed_at).toBeTruthy();
      expect(task.output_json).toBeTruthy();

      const output = JSON.parse(task.output_json || '{}') as {
        task_id:string;ai_calls:number;outbound_messages:number;processed_at:string;
      };
      expect(output.task_id).toBe(task.id);
      expect(output.ai_calls).toBe(0);
      expect(output.outbound_messages).toBe(0);
      expect(output.processed_at).toBeTruthy();
    }

    expect(tasks.results?.map(task => [task.id,task.task_type])).toEqual([
      ['execute-orbit','orbit_queue_audit'],
      ['execute-beacon','beacon_snapshot'],
    ]);

    const runs = await db.prepare(
      'SELECT task_id,status,error_code,summary,finished_at FROM agent_runs WHERE task_id IN (?,?) ORDER BY task_id',
    ).bind('execute-orbit','execute-beacon').all<{
      task_id:string;status:string;error_code:string|null;summary:string;finished_at:string|null;
    }>();
    expect(runs.results).toHaveLength(2);
    for (const run of runs.results || []) {
      expect(run.status).toBe('succeeded');
      expect(run.error_code).toBeNull();
      expect(run.finished_at).toBeTruthy();
      expect(run.summary).toMatch(/completed/i);
    }

    const after = await db.prepare(
      'SELECT (SELECT COUNT(*) FROM messages) AS messages,(SELECT COUNT(*) FROM deals) AS deals,(SELECT COUNT(*) FROM lead_events) AS events,(SELECT COUNT(*) FROM audit_log) AS audits',
    ).first<{messages:number;deals:number;events:number;audits:number}>();
    expect(after).toEqual(before);

    const status = await db.prepare(
      "SELECT (SELECT COUNT(*) FROM tasks WHERE status='running') AS running,(SELECT COUNT(*) FROM tasks WHERE status='queued') AS queued,(SELECT COUNT(*) FROM tasks WHERE status='succeeded') AS succeeded,(SELECT COUNT(*) FROM agent_runs WHERE status='running') AS running_runs,(SELECT COUNT(*) FROM agent_runs WHERE status='succeeded') AS succeeded_runs",
    ).first<{running:number;queued:number;succeeded:number;running_runs:number;succeeded_runs:number}>();
    expect(status).toEqual({
      running:0,queued:0,succeeded:2,running_runs:0,succeeded_runs:2,
    });
  });
});
