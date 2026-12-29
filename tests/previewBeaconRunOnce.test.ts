import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker=readFileSync(new URL('../src/worker/index.ts',import.meta.url),'utf8');
const schedulerStart=worker.indexOf('async function runScheduler');
const schedulerEnd=worker.indexOf("api.get('/agents/beacon/report'",schedulerStart);
const scheduler=worker.slice(schedulerStart,schedulerEnd);
const routeStart=worker.indexOf("api.post('/scheduler/preview/beacon/run-once'");
const routeEnd=worker.indexOf("api.post('/scheduler/resume'",routeStart);
const route=worker.slice(routeStart,routeEnd);

describe('Preview-only BEACON run-once execution',()=>{
  it('exposes the execution route only in Preview and to the Owner',()=>{
    expect(routeStart).toBeGreaterThanOrEqual(0);
    expect(route).toContain("c.env.APP_ENV !== 'preview'");
    expect(route).toContain("actor.role!=='owner'");
    expect(route).toContain("name='BEACON' AND role='analytics'");
  });

  it('fails closed unless outbound stays paused and BEACON is the only enabled agent',()=>{
    expect(route).toContain("settingValue(c.env.DB,'outbound_globally_paused')) !== true");
    expect(route).toContain("agent.enabled!==1 || agent.status!=='dry_run'");
    expect(route).toContain("SELECT COUNT(*) AS total FROM agents WHERE enabled=1 AND id<>?");
    expect(route).toContain("settingValue(c.env.DB,'agents_globally_paused')) !== false");
  });

  it('creates one internal BEACON task and records an audit event',()=>{
    expect(route).toContain("'beacon_snapshot','queued'");
    expect(route).toContain("'preview_beacon_run_once_requested'");
    expect(route).toContain("await runScheduler(c.env,now,agent.id,taskId)");
    expect(route).toContain('outbound_messages:0,ai_calls:0');
  });

  it('scopes task claims to BEACON and skips daily task creation for scoped runs',()=>{
    expect(scheduler).toContain('if (!onlyAgentId)');
    expect(scheduler).toContain('AND (? IS NULL OR t.agent_id=?)');
    expect(scheduler).toContain('AND (? IS NULL OR t.id=?)');
    expect(scheduler).toContain('onlyAgentId??null,onlyAgentId??null');
    expect(scheduler).toContain('onlyAgentId??null,onlyAgentId??null');
  });
});
