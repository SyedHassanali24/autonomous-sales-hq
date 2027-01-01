import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app=readFileSync(new URL('../src/client/App.tsx',import.meta.url),'utf8');
const styles=readFileSync(new URL('../src/client/styles.css',import.meta.url),'utf8');
const functionStart=app.indexOf('async function runPreviewBeaconOnce()');
const functionEnd=app.indexOf('async function cancelAgentTask',functionStart);
const runner=app.slice(functionStart,functionEnd);

describe('Owner-only Preview BEACON dashboard runner',()=>{
  it('is an explicit Owner action with a Preview-only confirmation',()=>{
    expect(functionStart).toBeGreaterThanOrEqual(0);
    expect(runner).toContain("member?.role!=='owner' || loading");
    expect(runner).toContain('window.confirm');
    expect(runner).toContain("health.environment!=='preview'");
    expect(runner).toContain("identity.member?.role!=='owner'");
  });

  it('checks outbound pause, isolated BEACON enablement and an empty scheduler before writes',()=>{
    expect(runner).toContain("health.outbound!=='paused'");
    expect(runner).toContain("agent.name==='BEACON' && agent.role==='analytics'");
    expect(runner).toContain("beacon.enabled!==0 || beacon.status!=='paused'");
    expect(runner).toContain("agent.name!=='BEACON' && agent.enabled!==0");
    expect(runner).toContain('status.globally_paused!==true');
    expect(runner).toContain('status.queued!==0 || status.running!==0');
    expect(runner.indexOf('PREVIEW_HEALTH_OR_OUTBOUND_GUARD_FAILED')).toBeLessThan(runner.indexOf('cleanupRequired=true'));
  });

  it('runs only the dedicated one-time BEACON endpoint and verifies its bounded result',()=>{
    expect(runner).toContain("'/agents/'+encodeURIComponent(beacon.id)");
    expect(runner).toContain("'/scheduler/resume'");
    expect(runner).toContain("'/scheduler/preview/beacon/run-once'");
    expect(runner).toContain("run.status!=='succeeded' || run.attempts!==1");
    expect(runner).toContain('run.ai_calls!==0 || run.outbound_messages!==0');
    expect(runner).toContain("task.task_type==='beacon_snapshot' && task.status==='succeeded'");
  });

  it('always invokes STOP ALL after the first write and confirms all agents plus outbound are paused',()=>{
    expect(runner).toContain('finally {');
    expect(runner).toContain("if(cleanupRequired)");
    expect(runner).toContain("'/scheduler/stop-all'");
    expect(runner).toContain("healthAfter.outbound==='paused'");
    expect(runner).toContain("agent.enabled===0 && agent.status==='paused'");
    expect(runner).toContain('safety_restored:safetyRestored');
  });

  it('renders the action only for the Owner and explains automatic cleanup',()=>{
    expect(app).toContain("{member?.role==='owner'&&<section className=\"beacon-once-panel\">");
    expect(app).toContain('Run BEACON once');
    expect(app).toContain('STOP ALL runs automatically');
    expect(styles).toContain('.beacon-once-panel');
    expect(styles).toContain('.beacon-once-result');
    expect(styles).toContain('@media(max-width:760px)');
    expect(styles).toContain('.beacon-once-panel{align-items:flex-start;flex-direction:column}');
  });
});
