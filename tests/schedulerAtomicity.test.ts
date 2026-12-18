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
    expect(stopAll).toContain("UPDATE agent_runs SET status='cancelled'");
    expect(stopAll).toContain("'scheduler_stop_all'");
  });

  it('makes manual dry-run queueing idempotent and audits only newly inserted tasks', () => {
    expect(runNow).toContain('await c.env.DB.batch([');
    expect(runNow).toContain('INSERT OR IGNORE INTO tasks');
    expect(runNow).toContain('WHERE changes() > 0');
    expect(runNow).toContain("getScheduledAgentTaskType(agent.role)");
    expect(runNow).toContain("task_type:taskType");
    expect(runNow).toContain("'agent_task_queued'");
  });

  it('cancels a queued task and writes audit only if the state transition succeeded', () => {
    expect(cancel).toContain('const cancelWrites=await c.env.DB.batch([');
    expect(cancel).toContain("WHERE id=? AND status='queued'");
    expect(cancel).toContain('WHERE changes() > 0');
    expect(cancel).toContain('cancelWrites[0]?.meta?.changes ?? 0');
  });

  it('keeps the scheduler internal-only and role-maps BEACON to read-only snapshots', () => {
    expect(worker).toContain("schedule.mode!=='dry_run'");
    expect(worker).toContain("task.task_type==='beacon_snapshot'");
    expect(worker).toContain("t.task_type='beacon_snapshot' AND a.role='analytics'");
    expect(worker).toContain("task.task_type==='pulse_digest'");
    expect(worker).toContain("t.task_type='pulse_digest' AND a.role='follow_up'");
    expect(worker).toContain("task.task_type==='closer_digest'");
    expect(worker).toContain("t.task_type='closer_digest' AND a.role='sales_support'");
    expect(worker).toContain("task.task_type==='relay_handover_digest'");
    expect(worker).toContain("t.task_type='relay_handover_digest' AND a.role='conversations'");
    expect(worker).toContain("task.task_type==='signal_review_digest'");
    expect(worker).toContain("t.task_type='signal_review_digest' AND a.role='qualification'");
    expect(worker).toContain("task.task_type==='studio_readiness_digest'");
    expect(worker).toContain("t.task_type='studio_readiness_digest' AND a.role='proposals'");
    expect(worker).toContain("t.task_type='scout_source_readiness_digest' AND a.role='lead_discovery'");
    expect(worker).toContain("task.task_type==='lens_evidence_digest'");
    expect(worker).toContain("t.task_type='lens_evidence_digest' AND a.role='research'");
    expect(worker).toContain("task.task_type==='echo_draft_digest'");
    expect(worker).toContain("t.task_type='echo_draft_digest' AND a.role='outreach'");
    expect(worker).toContain("t.task_type='orbit_queue_audit' AND a.role='manager'");
    expect(worker).toContain("task.task_type==='scout_source_readiness_digest'");
    expect(worker).toContain("t.task_type='scout_source_readiness_digest' AND a.role='lead_discovery'");
    expect(worker).toContain("mode:'internal_only'");
  });
});


describe('dry-run task and agent-run transition consistency', () => {
  const runStart = worker.indexOf('async function runScheduledAgentTask');
  const runEnd = worker.indexOf('async function runScheduler', runStart);
  const runTask = worker.slice(runStart, runEnd);

  it('commits role-aware task success and agent-run success in the same batch', () => {
    expect(runTask).toContain("await env.DB.batch([");
    expect(runTask).toContain("UPDATE tasks SET status='succeeded'");
    expect(runTask).toContain("UPDATE agent_runs SET status=CASE WHEN changes() > 0 THEN 'succeeded'");
  });

  it('does not record success when STOP ALL has already cancelled the task', () => {
    expect(runTask).toContain("WHEN (SELECT status FROM tasks WHERE id=?)='cancelled' THEN 'cancelled'");
    expect(runTask).toContain('STOP ALL cancelled the task before completion.');
  });

  it('commits retry/failure task state and run history together', () => {
    expect(runTask).toContain('const runStatus=retryable?');
    expect(runTask).toContain("UPDATE agent_runs SET status=CASE WHEN changes() > 0 THEN ?");
    expect(runTask).toContain('STOP ALL cancelled the task before failure handling.');
  });
});


describe('scheduler lease and STOP ALL run reconciliation', () => {
  const stopStart = worker.indexOf("api.post('/scheduler/stop-all'");
  const runNowStart = worker.indexOf("api.post('/agents/:id/run-now'", stopStart);
  const stopRoute = worker.slice(stopStart, runNowStart);
  const schedulerStart = worker.indexOf('async function runScheduler');
  const beaconStart = worker.indexOf("api.get('/agents/beacon/report'", schedulerStart);
  const schedulerCode = worker.slice(schedulerStart, beaconStart);

  it('cancels live agent-run records when STOP ALL cancels their tasks', () => {
    expect(stopRoute).toContain("UPDATE agent_runs SET status='cancelled'");
    expect(stopRoute).toContain("task_id IN (SELECT id FROM tasks WHERE status='cancelled')");
  });

  it('updates expired task and matching running record in the same D1 batch', () => {
    expect(schedulerCode).toContain('await env.DB.batch([');
    expect(schedulerCode).toContain("last_error_code='LEASE_EXPIRED'");
    expect(schedulerCode).toContain("status='failed',finished_at=?,error_code='LEASE_EXPIRED'");
    expect(schedulerCode).toContain("AND status='running' AND changes() > 0");
  });
});


describe('STOP ALL prevents late scheduler and manual task enqueue', () => {
  const runNowStart = worker.indexOf("api.post('/agents/:id/run-now'");
  const cancelStart = worker.indexOf("api.post('/tasks/:id/cancel'", runNowStart);
  const runNowRoute = worker.slice(runNowStart, cancelStart);
  const schedulerStart = worker.indexOf('async function runScheduler');
  const beaconStart = worker.indexOf("api.get('/agents/beacon/report'", schedulerStart);
  const schedulerCode = worker.slice(schedulerStart, beaconStart);

  it('rechecks the global pause and agent state inside the manual task INSERT', () => {
    expect(runNowRoute).toContain("SELECT ?,?,?, 'queued',10");
    expect(runNowRoute).toContain("getScheduledAgentTaskType(agent.role)");
    expect(runNowRoute).toContain("taskType==='beacon_snapshot'");
    expect(runNowRoute).toContain("taskType==='pulse_digest'");
    expect(runNowRoute).toContain("taskType==='closer_digest'");
    expect(runNowRoute).toContain("taskType==='relay_handover_digest'");
    expect(runNowRoute).toContain("taskType==='signal_review_digest'");
    expect(runNowRoute).toContain("taskType==='studio_readiness_digest'");
    expect(runNowRoute).toContain("taskType==='scout_source_readiness_digest'");
    expect(runNowRoute).toContain("taskType==='lens_evidence_digest'");
    expect(runNowRoute).toContain("taskType==='echo_draft_digest'");
    expect(runNowRoute).toContain("taskType==='orbit_queue_audit'");
    expect(runNowRoute).toContain("taskType==='scout_source_readiness_digest'");
    expect(runNowRoute).toContain("setting_key='agents_globally_paused' AND value_json='false'");
    expect(runNowRoute).toContain("WHERE id=? AND enabled=1 AND status='dry_run'");
    expect(runNowRoute).toContain("error:'SCHEDULER_OR_AGENT_PAUSED'");
  });

  it('rechecks pause and agent state inside each scheduled daily task INSERT', () => {
    expect(schedulerCode).toContain("SELECT ?,?,?, 'queued',50");
    expect(schedulerCode).toContain("getScheduledAgentTaskType(agent.role)");
    expect(schedulerCode).toContain("setting_key='agents_globally_paused' AND value_json='false'");
    expect(schedulerCode).toContain("WHERE id=? AND enabled=1 AND status='dry_run'");
  });
});

describe('scheduler handler start gate',()=>{
 const start=worker.indexOf('async function runScheduledAgentTask'); const end=worker.indexOf('async function runScheduler',start); const block=worker.slice(start,end);
 it('creates a run only while the task claim, agent state, role mapping and global pause remain valid',()=>{
  expect(block).toContain('INSERT INTO agent_runs(id,agent_id,task_id,status,summary) SELECT');
  expect(block).toContain("t.claim_token=? AND t.status='running'");
  expect(block).toContain("a.enabled=1 AND a.status='dry_run'");
  expect(block).toContain("setting_key='agents_globally_paused' AND value_json='false'");
  expect(block).toContain('if ((runStart.meta?.changes ?? 0) === 0) return;');
 });
});

describe('scheduler sequential lease allocation',()=>{
 const schedulerStart=worker.indexOf('async function runScheduler');
 const beaconStart=worker.indexOf("api.get('/agents/beacon/report'",schedulerStart);
 const schedulerCode=worker.slice(schedulerStart,beaconStart);
 it('allocates each 120-second lease only after the preceding task has finished',()=>{
  const claimLoop=schedulerCode.indexOf('for (let claimIndex=0; claimIndex<2; claimIndex++)');
  const leaseStart=schedulerCode.indexOf('const leaseStartedAt=new Date()',claimLoop);
  const execution=schedulerCode.indexOf('await runScheduledAgentTask(env,task,scheduledAt)',claimLoop);
  expect(claimLoop).toBeGreaterThanOrEqual(0);
  expect(leaseStart).toBeGreaterThan(claimLoop);
  expect(execution).toBeGreaterThan(leaseStart);
  expect(schedulerCode).toContain('for (const task of claimed.results||[]) await runScheduledAgentTask(env,task,scheduledAt)');
  expect(schedulerCode).toContain('const leaseUntil=new Date(leaseStartedAt.getTime()+120_000).toISOString()');
 });
});
