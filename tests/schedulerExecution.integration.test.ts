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
      expect(run.summary).toMatch(/completed|prepared/i);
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
  it('keeps queued tasks blocked when a declared prerequisite is missing or not succeeded', async () => {
    await db.prepare("UPDATE tasks SET status='cancelled' WHERE id IN ('execute-orbit','execute-beacon')").run();
    await db.batch([
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-failed-parent','agent-beacon','beacon_snapshot','failed',10,'{}','dependency-failed-parent-key','2026-12-19T11:00:00.000Z',3)",
      ),
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-child-failed','agent-orbit','orbit_queue_audit','queued',1,?,'dependency-child-failed-key','2026-12-19T11:00:00.000Z',3)",
      ).bind(JSON.stringify({ depends_on:['dependency-failed-parent'] })),
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-child-missing','agent-orbit','orbit_queue_audit','queued',2,?,'dependency-child-missing-key','2026-12-19T11:00:00.000Z',3)",
      ).bind(JSON.stringify({ depends_on:['dependency-does-not-exist'] })),
    ]);

    await invokeScheduler('2026-12-19T12:00:00.000Z');

    const children = await db.prepare(
      "SELECT id,status,attempts,claim_token,lease_until FROM tasks WHERE id IN ('dependency-child-failed','dependency-child-missing') ORDER BY id",
    ).all<{id:string;status:string;attempts:number;claim_token:string|null;lease_until:string|null}>();
    expect(children.results).toEqual([
      {id:'dependency-child-failed',status:'queued',attempts:0,claim_token:null,lease_until:null},
      {id:'dependency-child-missing',status:'queued',attempts:0,claim_token:null,lease_until:null},
    ]);
    const runs = await db.prepare('SELECT COUNT(*) AS total FROM agent_runs').first<{total:number}>();
    expect(runs?.total).toBe(0);
  });

  it('fails closed on malformed dependency declarations and permits a task after all prerequisites succeed', async () => {
    await db.prepare("UPDATE tasks SET status='cancelled' WHERE id IN ('execute-orbit','execute-beacon')").run();
    await db.batch([
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-parent-ready','agent-beacon','beacon_snapshot','succeeded',10,'{}','dependency-parent-ready-key','2026-12-19T11:00:00.000Z',3)",
      ),
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-child-ready','agent-orbit','orbit_queue_audit','queued',1,?,'dependency-child-ready-key','2026-12-19T11:00:00.000Z',3)",
      ).bind(JSON.stringify({ depends_on:['dependency-parent-ready'] })),
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-child-invalid','agent-orbit','orbit_queue_audit','queued',2,?,'dependency-child-invalid-key','2026-12-19T11:00:00.000Z',3)",
      ).bind(JSON.stringify({ depends_on:'dependency-parent-ready' })),
    ]);

    await invokeScheduler('2026-12-19T12:00:00.000Z');

    const tasks = await db.prepare(
      "SELECT id,status,attempts FROM tasks WHERE id IN ('dependency-child-ready','dependency-child-invalid') ORDER BY id",
    ).all<{id:string;status:string;attempts:number}>();
    expect(tasks.results).toEqual([
      {id:'dependency-child-invalid',status:'queued',attempts:0},
      {id:'dependency-child-ready',status:'succeeded',attempts:1},
    ]);
    const run = await db.prepare(
      "SELECT task_id,status FROM agent_runs WHERE task_id='dependency-child-ready'",
    ).first<{task_id:string;status:string}>();
    expect(run).toEqual({task_id:'dependency-child-ready',status:'succeeded'});
  });

  it('executes all ten role-mapped internal handlers across bounded scheduled batches without customer-facing side effects', async () => {
    await db.prepare(
      "UPDATE agents SET enabled=1,status='dry_run',schedule_json='{}'",
    ).run();

    const additional = [
      ['execute-scout','agent-scout','scout_source_readiness_digest'],
      ['execute-lens','agent-lens','lens_evidence_digest'],
      ['execute-signal','agent-signal','signal_review_digest'],
      ['execute-echo','agent-echo','echo_draft_digest'],
      ['execute-relay','agent-relay','relay_handover_digest'],
      ['execute-closer','agent-closer','closer_digest'],
      ['execute-pulse','agent-pulse','pulse_digest'],
      ['execute-studio','agent-studio','studio_readiness_digest'],
    ] as const;

    await db.batch(additional.map(([id,agentId,taskType],index)=>db.prepare(
      'INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES (?,?,?,\'queued\',?,?,?, ?,3)',
    ).bind(
      id,agentId,taskType,20+index,'{}',id+'-idempotency','2026-12-19T11:00:00.000Z',
    )));

    const before = await db.prepare(
      'SELECT (SELECT COUNT(*) FROM messages) AS messages,(SELECT COUNT(*) FROM deals) AS deals,(SELECT COUNT(*) FROM lead_events) AS events,(SELECT COUNT(*) FROM audit_log) AS audits',
    ).first<{messages:number;deals:number;events:number;audits:number}>();

    // The production scheduler intentionally handles no more than two tasks
    // per cron invocation; run five isolated ticks to drain these ten tasks.
    for (const scheduledAt of [
      '2026-12-19T12:00:00.000Z',
      '2026-12-19T12:15:00.000Z',
      '2026-12-19T12:30:00.000Z',
      '2026-12-19T12:45:00.000Z',
      '2026-12-19T13:00:00.000Z',
    ]) {
      await invokeScheduler(scheduledAt);
    }

    const tasks = await db.prepare(
      "SELECT id,agent_id,task_type,status,attempts,claim_token,lease_until,last_error_code,output_json FROM tasks ORDER BY id",
    ).all<{
      id:string;agent_id:string;task_type:string;status:string;attempts:number;
      claim_token:string|null;lease_until:string|null;last_error_code:string|null;output_json:string|null;
    }>();
    expect(tasks.results).toHaveLength(10);

    const expected = new Map([
      ['agent-orbit','orbit_queue_audit'],
      ['agent-scout','scout_source_readiness_digest'],
      ['agent-lens','lens_evidence_digest'],
      ['agent-signal','signal_review_digest'],
      ['agent-echo','echo_draft_digest'],
      ['agent-relay','relay_handover_digest'],
      ['agent-closer','closer_digest'],
      ['agent-pulse','pulse_digest'],
      ['agent-studio','studio_readiness_digest'],
      ['agent-beacon','beacon_snapshot'],
    ]);
    const observed = new Set<string>();
    for (const task of tasks.results || []) {
      expect(task.status).toBe('succeeded');
      expect(task.attempts).toBe(1);
      expect(task.claim_token).toBeNull();
      expect(task.lease_until).toBeNull();
      expect(task.last_error_code).toBeNull();
      expect(expected.get(task.agent_id)).toBe(task.task_type);
      observed.add(task.agent_id);

      const output = JSON.parse(task.output_json || '{}') as {
        task_id:string;ai_calls:number;outbound_messages:number;processed_at:string;
      };
      expect(output.task_id).toBe(task.id);
      expect(output.ai_calls).toBe(0);
      expect(output.outbound_messages).toBe(0);
      expect(output.processed_at).toBeTruthy();
    }
    expect(observed.size).toBe(10);

    const runs = await db.prepare(
      'SELECT task_id,status,error_code,summary,finished_at FROM agent_runs ORDER BY task_id',
    ).all<{
      task_id:string;status:string;error_code:string|null;summary:string;finished_at:string|null;
    }>();
    expect(runs.results).toHaveLength(10);
    for (const run of runs.results || []) {
      expect(run.status).toBe('succeeded');
      expect(run.error_code).toBeNull();
      expect(run.finished_at).toBeTruthy();
      expect(run.summary).toMatch(/completed|prepared/i);
    }

    const after = await db.prepare(
      'SELECT (SELECT COUNT(*) FROM messages) AS messages,(SELECT COUNT(*) FROM deals) AS deals,(SELECT COUNT(*) FROM lead_events) AS events,(SELECT COUNT(*) FROM audit_log) AS audits',
    ).first<{messages:number;deals:number;events:number;audits:number}>();
    expect(after).toEqual(before);

    const status = await db.prepare(
      "SELECT (SELECT COUNT(*) FROM tasks WHERE status='queued') AS queued,(SELECT COUNT(*) FROM tasks WHERE status='running') AS running,(SELECT COUNT(*) FROM tasks WHERE status='succeeded') AS succeeded,(SELECT COUNT(*) FROM agent_runs WHERE status='running') AS running_runs,(SELECT COUNT(*) FROM agent_runs WHERE status='succeeded') AS succeeded_runs",
    ).first<{queued:number;running:number;succeeded:number;running_runs:number;succeeded_runs:number}>();
    expect(status).toEqual({
      queued:0,running:0,succeeded:10,running_runs:0,succeeded_runs:10,
    });
  });

  it('fails closed on self-dependencies, circular prerequisites and dependency lists over ten entries', async () => {
    await db.prepare("UPDATE tasks SET status='cancelled' WHERE id IN ('execute-orbit','execute-beacon')").run();
    const overflowDependencies = Array.from({ length: 11 }, (_, index) => 'missing-dependency-' + index);
    await db.batch([
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-cycle-a','agent-orbit','orbit_queue_audit','queued',1,?,'dependency-cycle-a-key','2026-12-19T11:00:00.000Z',3)",
      ).bind(JSON.stringify({ depends_on:['dependency-cycle-b'] })),
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-cycle-b','agent-orbit','orbit_queue_audit','queued',2,?,'dependency-cycle-b-key','2026-12-19T11:00:00.000Z',3)",
      ).bind(JSON.stringify({ depends_on:['dependency-cycle-a'] })),
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-self','agent-orbit','orbit_queue_audit','queued',3,?,'dependency-self-key','2026-12-19T11:00:00.000Z',3)",
      ).bind(JSON.stringify({ depends_on:['dependency-self'] })),
      db.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('dependency-overflow','agent-orbit','orbit_queue_audit','queued',4,?,'dependency-overflow-key','2026-12-19T11:00:00.000Z',3)",
      ).bind(JSON.stringify({ depends_on:overflowDependencies })),
    ]);

    await invokeScheduler('2026-12-19T12:00:00.000Z');

    const tasks = await db.prepare(
      "SELECT id,status,attempts,claim_token,lease_until FROM tasks WHERE id IN ('dependency-cycle-a','dependency-cycle-b','dependency-self','dependency-overflow') ORDER BY id",
    ).all<{id:string;status:string;attempts:number;claim_token:string|null;lease_until:string|null}>();
    expect(tasks.results).toEqual([
      {id:'dependency-cycle-a',status:'queued',attempts:0,claim_token:null,lease_until:null},
      {id:'dependency-cycle-b',status:'queued',attempts:0,claim_token:null,lease_until:null},
      {id:'dependency-overflow',status:'queued',attempts:0,claim_token:null,lease_until:null},
      {id:'dependency-self',status:'queued',attempts:0,claim_token:null,lease_until:null},
    ]);
    const runs = await db.prepare('SELECT COUNT(*) AS total FROM agent_runs').first<{total:number}>();
    expect(runs?.total).toBe(0);
  });
});
