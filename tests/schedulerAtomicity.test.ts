import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

function routeBlock(start: string, end: string): string {
  const startAt = worker.indexOf(start);
  const endAt = worker.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Could not locate route block: ${start}`);
  return worker.slice(startAt, endAt);
}

describe('scheduler and dry-run control audit atomicity', () => {
  const agentUpdate = routeBlock("api.patch('/agents/:id'", "api.get('/tasks'");
  const resume = routeBlock("api.post('/scheduler/resume'", "api.post('/scheduler/stop-all'");
  const stopAll = routeBlock("api.post('/scheduler/stop-all'", "api.post('/agents/:id/run-now'");
  const runNow = routeBlock("api.post('/agents/:id/run-now'", "api.post('/tasks/:id/cancel'");
  const cancel = routeBlock("api.post('/tasks/:id/cancel'", "api.all('*'");

  it('updates an agent schedule and audit record in one optimistic D1 batch', () => {
    expect(agentUpdate).toContain('const agentWrites = await c.env.DB.batch([');
    expect(agentUpdate).toContain('AND enabled=? AND status=? AND timezone=? AND schedule_json=?');
    expect(agentUpdate).toContain('WHERE changes() > 0');
    expect(agentUpdate).toContain('AGENT_UPDATE_CONFLICT');
  });

  it('records scheduler resume in the same batch as the global pause change', () => {
    expect(resume).toContain('await c.env.DB.batch([');
    expect(resume).toContain("VALUES('agents_globally_paused','false')");
    expect(resume).toContain("'scheduler_resumed'");
  });

  it('records STOP ALL together with pause, agent disable and queued-task cancellation', () => {
    expect(stopAll).toContain('await c.env.DB.batch([');
    expect(stopAll).toContain("VALUES('agents_globally_paused','true')");
    expect(stopAll).toContain("UPDATE agents SET enabled=0,status='paused'");
    expect(stopAll).toContain("UPDATE tasks SET status='cancelled'");
    expect(stopAll).toContain("'scheduler_stop_all'");
  });

  it('makes manual dry-run queueing idempotent and audits only newly inserted tasks', () => {
    expect(runNow).toContain('await c.env.DB.batch([');
    expect(runNow).toContain('INSERT OR IGNORE INTO tasks');
    expect(runNow).toContain('WHERE changes() > 0');
    expect(runNow).toContain("idempotency_key:idempotencyKey");
  });

  it('cancels a queued task and writes audit only if the state transition succeeded', () => {
    expect(cancel).toContain('const cancelWrites=await c.env.DB.batch([');
    expect(cancel).toContain("WHERE id=? AND status='queued'");
    expect(cancel).toContain('WHERE changes() > 0');
    expect(cancel).toContain('cancelWrites[0]?.meta?.changes ?? 0');
  });

  it('keeps every scheduler execution on dry-run-only mode', () => {
    expect(worker).toContain("schedule.mode!=='dry_run'");
    expect(worker).toContain("task_type='dry_run'");
    expect(worker).toContain("mode:'dry_run_only'");
  });
});
