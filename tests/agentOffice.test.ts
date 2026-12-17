import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  getAgentOfficeStatus,
  isAgentOfficeSnapshotFresh,
  buildOfficeTravelPath,
  type AgentOfficeAgent,
  type AgentOfficeTask,
} from '../src/client/agentOfficeModel';
import { getScheduledAgentTaskType } from '../src/shared/taskPolicy';

const makeAgent = (role: string, id = 'agent-1'): AgentOfficeAgent => ({
  id,
  name: role.toUpperCase(),
  role,
  enabled: 1,
  status: 'ready',
});

const makeTask = (agentId: string, status: string, taskType = 'dry_run'): AgentOfficeTask => ({
  id: 'task-1',
  agent_id: agentId,
  task_type: taskType,
  status,
});

describe('Live Agent Office role-aware status model', () => {
  it('freezes persisted running work when the snapshot is stale', () => {
    const result = getAgentOfficeStatus(makeAgent('analytics'), [makeTask('agent-1', 'running', 'beacon_snapshot')], false, false);
    expect(result).toMatchObject({ kind: 'stale', label: 'SYNC STALE', moving: false, task: null, reason: 'stale_snapshot' });
  });

  it('keeps disabled agents paused and stationary', () => {
    const result = getAgentOfficeStatus({ ...makeAgent('analytics'), enabled: 0, status: 'paused' }, [makeTask('agent-1', 'running', 'beacon_snapshot')], false);
    expect(result).toMatchObject({ kind: 'paused', label: 'PAUSED', moving: false, reason: 'agent_disabled' });
  });

  it('honours STOP ALL even if a stale running task is returned', () => {
    const result = getAgentOfficeStatus(makeAgent('analytics'), [makeTask('agent-1', 'running', 'beacon_snapshot')], true);
    expect(result).toMatchObject({ kind: 'paused', label: 'PAUSED', moving: false, reason: 'global_pause' });
  });

  it.each([
    'manager',
    'lead_discovery',
    'research',
    'qualification',
    'outreach',
    'conversations',
    'sales_support',
    'follow_up',
    'proposals',
    'analytics',
  ])('shows %s role work only for its scheduler-approved task type', (role) => {
    const taskType = getScheduledAgentTaskType(role);
    expect(taskType).not.toBeNull();
    expect(taskType).not.toBe('dry_run');
    if (!taskType || taskType === 'dry_run') throw new Error(`No role-specific task is configured for ${role}`);
    const result = getAgentOfficeStatus(makeAgent(role), [makeTask('agent-1', 'running', taskType)], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });

  it('keeps dry-run heartbeats stationary for all roles', () => {
    const result = getAgentOfficeStatus(makeAgent('manager'), [makeTask('agent-1', 'running')], false);
    expect(result).toMatchObject({ kind: 'heartbeat', label: 'HEARTBEAT', moving: false, reason: null });
  });

  it('blocks a running task assigned to the wrong role', () => {
    const result = getAgentOfficeStatus(makeAgent('manager'), [makeTask('agent-1', 'running', 'beacon_snapshot')], false);
    expect(result).toMatchObject({ kind: 'blocked', label: 'BLOCKED', moving: false, reason: 'task_role_mismatch' });
  });

  it('blocks an unknown running task type instead of animating it', () => {
    const result = getAgentOfficeStatus(makeAgent('manager'), [makeTask('agent-1', 'running', 'unknown_task')], false);
    expect(result).toMatchObject({ kind: 'blocked', label: 'BLOCKED', moving: false, reason: 'task_role_mismatch' });
  });

  it('blocks a queued task assigned to the wrong role', () => {
    const result = getAgentOfficeStatus(makeAgent('manager'), [makeTask('agent-1', 'queued', 'beacon_snapshot')], false);
    expect(result).toMatchObject({ kind: 'blocked', label: 'BLOCKED', moving: false, reason: 'task_role_mismatch' });
  });

  it('shows a valid queued task without movement', () => {
    const result = getAgentOfficeStatus(makeAgent('analytics'), [makeTask('agent-1', 'queued', 'beacon_snapshot')], false);
    expect(result).toMatchObject({ kind: 'queued', label: 'QUEUED', moving: false });
  });

  it('returns a recently successful role-matched task to its assigned desk', () => {
    const completedAt='2026-12-17T06:00:05.000Z';
    const result=getAgentOfficeStatus(
      makeAgent('analytics'),
      [{...makeTask('agent-1','succeeded','beacon_snapshot'),completed_at:completedAt}],
      false,
      true,
      Date.parse('2026-12-17T06:00:10.000Z'),
    );
    expect(result).toMatchObject({kind:'returning',label:'RETURNING',moving:true,reason:null});
  });

  it('does not return failed, mismatched, or dry-run tasks', () => {
    const now=Date.parse('2026-12-17T06:00:10.000Z');
    const recent={...makeTask('agent-1','succeeded','beacon_snapshot'),completed_at:'2026-12-17T06:00:05.000Z'};
    expect(getAgentOfficeStatus(makeAgent('analytics'),[{...recent,status:'failed'}],false,true,now).kind).toBe('standby');
    expect(getAgentOfficeStatus(makeAgent('manager'),[recent],false,true,now).kind).toBe('standby');
    expect(getAgentOfficeStatus(makeAgent('analytics'),[{...recent,task_type:'dry_run'}],false,true,now).kind).toBe('standby');
  });

  it('expires the return animation after the short completion window', () => {
    const result=getAgentOfficeStatus(
      makeAgent('analytics'),
      [{...makeTask('agent-1','succeeded','beacon_snapshot'),completed_at:'2026-12-17T06:00:05.000Z'}],
      false,
      true,
      Date.parse('2026-12-17T06:00:18.000Z'),
    );
    expect(result).toMatchObject({kind:'standby',moving:false});
  });

  it('keeps completed task return motion stopped while paused or stale', () => {
    const task={...makeTask('agent-1','succeeded','beacon_snapshot'),completed_at:'2026-12-17T06:00:05.000Z'};
    const now=Date.parse('2026-12-17T06:00:10.000Z');
    expect(getAgentOfficeStatus(makeAgent('analytics'),[task],true,true,now).kind).toBe('paused');
    expect(getAgentOfficeStatus(makeAgent('analytics'),[task],false,false,now).kind).toBe('stale');
  });

  it('shows standby when no task is active', () => {
    const result = getAgentOfficeStatus(makeAgent('manager'), [], false);
    expect(result).toMatchObject({ kind: 'standby', label: 'STANDBY', moving: false, task: null });
  });

  it('ignores tasks that belong to another agent', () => {
    const result = getAgentOfficeStatus(makeAgent('manager'), [makeTask('agent-other', 'running', 'orbit_queue_audit')], false);
    expect(result).toMatchObject({ kind: 'standby', moving: false, task: null });
  });
});

describe('Live Agent Office responsive desk-to-table paths',()=>{
  it('routes from the left desk to the table on desktop',()=>{const d=buildOfficeTravelPath({x:0,y:40,width:180,height:60},{x:400,y:100,width:180,height:220});expect(d).toMatch(/^M 180\.0 70\.0 C /);expect(d).toContain('400.0');});
  it('routes from the right desk to the table on desktop',()=>{const d=buildOfficeTravelPath({x:700,y:40,width:180,height:60},{x:300,y:100,width:180,height:220});expect(d).toMatch(/^M 700\.0 70\.0 C /);expect(d).toContain('480.0');});
  it('uses vertical routes when the shared hub stacks above desks on mobile',()=>{const d=buildOfficeTravelPath({x:150,y:400,width:200,height:80},{x:100,y:80,width:300,height:160});expect(d).toMatch(/^M 250\.0 400\.0 C /);expect(d).toContain('240.0');});
});

describe('Live Agent Office sync freshness', () => {
  it('marks a recent successful snapshot as live', () => {
    expect(isAgentOfficeSnapshotFresh('2026-12-16T10:00:10.000Z', Date.parse('2026-12-16T10:00:20.000Z'))).toBe(true);
  });

  it('marks a snapshot stale after the 15-second freshness window', () => {
    expect(isAgentOfficeSnapshotFresh('2026-12-16T10:00:00.000Z', Date.parse('2026-12-16T10:00:16.000Z'))).toBe(false);
  });

  it('treats missing or invalid timestamps as stale', () => {
    expect(isAgentOfficeSnapshotFresh('', Date.parse('2026-12-16T10:00:20.000Z'))).toBe(false);
    expect(isAgentOfficeSnapshotFresh('not-a-time', Date.parse('2026-12-16T10:00:20.000Z'))).toBe(false);
  });

  it('does not treat a clock-skewed future timestamp as live', () => {
    expect(isAgentOfficeSnapshotFresh('2026-12-16T10:02:00.000Z', Date.parse('2026-12-16T10:00:00.000Z'))).toBe(false);
  });
});


describe('Live Agent Office accessibility structure', () => {
  const markup = readFileSync(new URL('../src/client/AgentOffice.tsx', import.meta.url), 'utf8');

  it('uses labelled desk lists and a separate shared-table group', () => {
    expect(markup).toContain('role="group" aria-label="Shared agent office floor"');
    expect(markup).toContain('role="list" aria-label="Left office desks"');
    expect(markup).toContain('role="list" aria-label="Right office desks"');
    expect(markup).toContain('role="group" aria-label="Shared work table"');
    expect(markup).toContain('role="listitem"');
    expect(markup).toContain('role="group" aria-label="Agent status legend"');
    expect(markup).toContain('className="office-route-layer"');
    expect(markup).toContain('new ResizeObserver');
    expect(markup).toContain('<animateMotion');
    expect(markup).toContain('repeatCount="1"');
    expect(markup).toContain("keyPoints={route.phase==='return'?'1;0':undefined}");
    expect(markup).toContain("dur={route.phase==='return'?'1.8s':'2.8s'}");
    expect(markup).toContain('syncFresh && !globallyPaused && travelPaths.map');
    expect(markup).toContain('Snapshot is stale; every agent marker and route is frozen until fresh data arrives.');
  });

  it('announces sync freshness without repeatedly announcing the whole floor', () => {
    const floorTag = markup.match(/<div className="office-floor"[^>]*>/)?.[0] ?? '';
    expect(floorTag).not.toContain('aria-live');
    expect(markup).toContain('aria-live="polite" aria-atomic="true"');
  });
});
