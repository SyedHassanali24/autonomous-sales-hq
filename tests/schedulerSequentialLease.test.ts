import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const schedulerStart = worker.indexOf('async function runScheduler');
const schedulerEnd = worker.indexOf("api.get('/agents/beacon/report'", schedulerStart);
const scheduler = worker.slice(schedulerStart, schedulerEnd);

describe('scheduler sequential lease claims', () => {
  it('claims at most one task per lease before executing it', () => {
    expect(scheduler).toContain('for (let claimIndex=0; claimIndex<2; claimIndex++)');
    expect(scheduler).toContain('LIMIT 1)');
    expect(scheduler).toContain('const claimToken=crypto.randomUUID()');
    expect(scheduler).toContain('const leaseStartedAt=new Date()');
  });

  it('finishes the current task before creating the next claim token', () => {
    const loopStart = scheduler.indexOf('for (let claimIndex=0; claimIndex<2; claimIndex++)');
    const token = scheduler.indexOf('const claimToken=crypto.randomUUID()', loopStart);
    const execute = scheduler.indexOf('await runScheduledAgentTask(env,task,scheduledAt)', token);
    const loopEnd = scheduler.indexOf('\n  }', execute);
    const nextLoop = scheduler.indexOf('claimIndex++', loopStart);
    expect(loopStart).toBeGreaterThanOrEqual(0);
    expect(token).toBeGreaterThan(loopStart);
    expect(execute).toBeGreaterThan(token);
    expect(loopEnd).toBeGreaterThan(execute);
    expect(nextLoop).toBeGreaterThan(loopStart);
    expect(scheduler.slice(token, execute)).toContain('leaseUntil');
    expect(scheduler.slice(execute, loopEnd)).not.toContain('const claimToken');
  });

  it('stops claiming when no task was acquired', () => {
    expect(scheduler).toContain("if (!(claimed.results||[]).length) break;");
  });
});
