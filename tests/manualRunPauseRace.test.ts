import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const start = worker.indexOf("api.post('/agents/:id/run-now'");
const end = worker.indexOf("api.post('/tasks/:id/cancel'", start);
const route = worker.slice(start, end);

describe('manual Run now pause race handling', () => {
  it('rechecks the scheduler pause and agent state when the guarded insert creates no task', () => {
    const missingTask = route.indexOf('if (!task) {');
    const pauseRecheck = route.indexOf("settingValue(c.env.DB,'agents_globally_paused')", missingTask);
    const agentRecheck = route.indexOf("SELECT enabled,status FROM agents WHERE id=?", missingTask);
    expect(missingTask).toBeGreaterThanOrEqual(0);
    expect(pauseRecheck).toBeGreaterThan(missingTask);
    expect(agentRecheck).toBeGreaterThan(missingTask);
    expect(route.slice(missingTask)).toContain("currentPause!==false");
    expect(route.slice(missingTask)).toContain("currentAgent?.enabled!==1");
    expect(route.slice(missingTask)).toContain("currentAgent.status!=='dry_run'");
  });

  it('returns a conflict for a pause race instead of misreporting an internal server error', () => {
    const missingTask = route.indexOf('if (!task) {');
    const pauseRejection = route.indexOf("error:'SCHEDULER_OR_AGENT_PAUSED'", missingTask);
    const fallback = route.indexOf("error:'AGENT_TASK_NOT_CREATED'", missingTask);
    expect(pauseRejection).toBeGreaterThan(missingTask);
    expect(fallback).toBeGreaterThan(pauseRejection);
    expect(route.slice(missingTask, fallback)).toContain('},409)');
    expect(route.slice(missingTask, fallback)).not.toContain('},500)');
    expect(route).toContain("if (task.status==='cancelled') return c.json({error:'SCHEDULER_OR_AGENT_PAUSED'");
  });

  it('keeps the database INSERT conditional on the global pause and enabled dry-run agent', () => {
    expect(route).toContain("setting_key='agents_globally_paused' AND value_json='false'");
    expect(route).toContain("WHERE id=? AND enabled=1 AND status='dry_run'");
    expect(route).toContain('INSERT OR IGNORE INTO tasks');
  });
});
