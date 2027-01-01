import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const orbit = readFileSync(new URL('../src/shared/orbit.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');

describe('ORBIT scheduled queue audit task', () => {
  const loaderStart = worker.indexOf('async function loadOrbitQueueAudit');
  const loaderEnd = worker.indexOf('async function loadEchoDraftDigest', loaderStart);
  const loader = worker.slice(loaderStart, loaderEnd);
  const handlerStart = worker.indexOf('async function runScheduledAgentTask');
  const handlerEnd = worker.indexOf('async function runScheduler', handlerStart);
  const handler = worker.slice(handlerStart, handlerEnd);

  it('reads scheduler task/agent state and pause only', () => {
    expect(loader).toContain("settingValue(db,'agents_globally_paused')");
    expect(loader).toContain('FROM tasks t JOIN agents a ON a.id=t.agent_id');
    expect(loader).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
  });

  it('maps ORBIT only to manager role', () => {
    expect(policy).toContain("if (role === 'manager') return 'orbit_queue_audit';");
    expect(handler).toContain("task.task_type==='orbit_queue_audit'");
    expect(worker).toContain("t.task_type='orbit_queue_audit' AND a.role='manager'");
  });

  it('never enqueues, claims, retries, repairs, or cancels tasks from the audit', () => {
    expect(orbit).toContain('does not claim, enqueue, retry, repair or cancel any task');
    expect(handler).toContain('No task was claimed, enqueued, retried, repaired or cancelled.');
    expect(handler).not.toMatch(/sendMessage|sendEmail|fetch\s*\(/i);
  });
});
