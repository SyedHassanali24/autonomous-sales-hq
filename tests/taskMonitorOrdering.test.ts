import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const worker=readFileSync(new URL('../src/worker/index.ts',import.meta.url),'utf8');
describe('live scheduler task snapshot ordering and privacy',()=>{
 const start=worker.indexOf("api.get('/tasks'"); const end=worker.indexOf("api.get('/scheduler/status'",start); const route=worker.slice(start,end);
 it('keeps running and queued tasks ahead of terminal history',()=>{expect(start).toBeGreaterThanOrEqual(0);expect(end).toBeGreaterThan(start);expect(route).toContain("ORDER BY CASE WHEN t.status='running' THEN 0 WHEN t.status='queued' THEN 1 ELSE 2 END");expect(route).toContain("CASE WHEN t.status IN ('running','queued') THEN t.run_after END ASC");expect(route).toContain('COALESCE(t.completed_at,t.run_after) DESC LIMIT ?');});
 it('bounds the snapshot limit',()=>{expect(route).toContain("Math.max(1,Math.min(100,Number(c.req.query('limit')||50)))");expect(route).toContain('LIMIT ?');expect(route).toContain('.bind(limit).all<{id:string;agent_id:string;agent_name:string;task_type:string;status:string;priority:number;output_json:string|null;run_after:string;attempts:number;max_attempts:number;last_error_code:string|null;completed_at:string|null}>()');});
 it('returns safe task metadata only',()=>{expect(route).toContain('result_summary:summarizeAgentTask(task)');for(const key of ['input_json','idempotency_key','lease_until','claim_token'])expect(route).not.toContain(key);expect(route).not.toContain('return c.json({tasks:result.results');});
});