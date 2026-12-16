import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

describe('live scheduler task snapshot ordering', () => {
  it('keeps every running and queued task ahead of terminal history rows', () => {
    const start = worker.indexOf("api.get('/tasks'");
    const end = worker.indexOf("api.get('/scheduler/status'", start);
    if (start < 0 || end < 0) throw new Error('Could not locate task-list route.');
    const route = worker.slice(start, end);

    expect(route).toContain("ORDER BY CASE WHEN t.status='running' THEN 0 WHEN t.status='queued' THEN 1 ELSE 2 END");
    expect(route).toContain("CASE WHEN t.status IN ('running','queued') THEN t.run_after END ASC");
    expect(route).toContain("COALESCE(t.completed_at,t.run_after) DESC LIMIT ?");
  });

  it('keeps the task snapshot bounded by the caller-provided limit', () => {
    const start = worker.indexOf("api.get('/tasks'");
    const end = worker.indexOf("api.get('/scheduler/status'", start);
    const route = worker.slice(start, end);
    expect(route).toContain('Math.max(1,Math.min(100,Number(c.req.query(\'limit\')||50)))');
    expect(route).toContain('LIMIT ?').toContain('bind(limit).all()');
  });
});
