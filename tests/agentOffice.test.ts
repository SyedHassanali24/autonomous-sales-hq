import { describe, expect, it } from 'vitest';
import { getAgentOfficeStatus, isAgentOfficeSnapshotFresh, type AgentOfficeAgent, type AgentOfficeTask } from '../src/client/agentOfficeModel';

const agent: AgentOfficeAgent = {
  id: 'agent-orbit',
  name: 'ORBIT',
  role: 'orchestrator',
  enabled: 1,
  status: 'ready',
};

const task = (status: string, task_type = 'dry_run'): AgentOfficeTask => ({
  id: 'task-1',
  agent_id: agent.id,
  task_type,
  status,
});

describe('Live Agent Office status model', () => {
  it('keeps every disabled agent paused and stationary', () => {
    const result = getAgentOfficeStatus({ ...agent, enabled: 0, status: 'paused' }, [task('running')], false);
    expect(result).toMatchObject({ kind: 'paused', label: 'PAUSED', moving: false, reason: 'agent_disabled' });
  });

  it('honours STOP ALL even if a stale running task is returned', () => {
    const result = getAgentOfficeStatus(agent, [task('running')], true);
    expect(result).toMatchObject({ kind: 'paused', label: 'PAUSED', moving: false, reason: 'global_pause' });
  });

  it('shows movement only for an enabled agent with an actual running task', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'beacon_snapshot')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });


  it('keeps dry-run heartbeats stationary and does not label them as productive work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'dry_run')], false);
    expect(result).toMatchObject({ kind: 'heartbeat', label: 'HEARTBEAT', moving: false, reason: null });
  });

  it('shows the PULSE internal digest as role-specific work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'pulse_digest')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });


  it('shows the CLOSER saved-discovery digest as role-specific internal work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'closer_digest')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });


  it('shows the RELAY verbatim handover digest as role-specific internal work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'relay_handover_digest')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });


  it('shows the SIGNAL saved-score review as role-specific internal work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'signal_review_digest')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });


  it('shows the STUDIO read-only readiness digest as role-specific internal work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'studio_readiness_digest')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });


  it('shows SCOUT source-registry readiness checks as role-specific internal work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'scout_source_readiness_digest')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });


  it('shows LENS saved-source evidence audit as role-specific internal work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'lens_evidence_digest')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });


  it('shows ECHO permission-gated draft preparation as role-specific internal work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'echo_draft_digest')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });

  it('shows ORBIT queue audit as role-specific internal work', () => {
    const result = getAgentOfficeStatus(agent, [task('running', 'orbit_queue_audit')], false);
    expect(result).toMatchObject({ kind: 'working', label: 'WORKING', moving: true, reason: null });
  });

  it('shows queued work without movement', () => {
    const result = getAgentOfficeStatus(agent, [task('queued')], false);
    expect(result).toMatchObject({ kind: 'queued', label: 'QUEUED', moving: false });
  });

  it('shows standby when no task is active', () => {
    const result = getAgentOfficeStatus(agent, [], false);
    expect(result).toMatchObject({ kind: 'standby', label: 'STANDBY', moving: false, task: null });
  });

  it('ignores tasks that belong to another agent', () => {
    const result = getAgentOfficeStatus(agent, [{ ...task('running'), agent_id: 'agent-scout' }], false);
    expect(result).toMatchObject({ kind: 'standby', moving: false, task: null });
  });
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
