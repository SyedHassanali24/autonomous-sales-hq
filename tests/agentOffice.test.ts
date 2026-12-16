import { describe, expect, it } from 'vitest';
import { getAgentOfficeStatus, type AgentOfficeAgent, type AgentOfficeTask } from '../src/client/agentOfficeModel';

const agent: AgentOfficeAgent = {
  id: 'agent-orbit',
  name: 'ORBIT',
  role: 'orchestrator',
  enabled: 1,
  status: 'ready',
};

const task = (status: string): AgentOfficeTask => ({
  id: 'task-1',
  agent_id: agent.id,
  task_type: 'dry_run',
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
    const result = getAgentOfficeStatus(agent, [task('running')], false);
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
