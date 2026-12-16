export type AgentOfficeAgent = {
  id: string;
  name: string;
  role: string;
  enabled: number;
  status: string;
};

export type AgentOfficeTask = {
  id: string;
  agent_id: string;
  task_type: string;
  status: string;
  run_after?: string;
};

export function isAgentOfficeSnapshotFresh(
  lastUpdated: string,
  nowMs: number,
  maxAgeMs = 15_000,
): boolean {
  if (!lastUpdated) return false;
  const updatedAt = Date.parse(lastUpdated);
  if (!Number.isFinite(updatedAt)) return false;
  const ageMs = nowMs - updatedAt;
  return ageMs >= -60_000 && ageMs <= maxAgeMs;
}

export type AgentOfficeState = {
  kind: 'working' | 'heartbeat' | 'queued' | 'paused' | 'standby';
  label: 'WORKING' | 'HEARTBEAT' | 'QUEUED' | 'PAUSED' | 'STANDBY';
  moving: boolean;
  task: AgentOfficeTask | null;
  reason: 'global_pause' | 'agent_disabled' | null;
};

/**
 * Derive the floor marker only from persisted scheduler state.
 * Visual movement is allowed only for an enabled agent running one of the
 * implemented role-specific tasks while global pause is off. Dry-run heartbeats
 * are explicitly stationary and are never represented as productive work.
 */
export function getAgentOfficeStatus(
  agent: AgentOfficeAgent,
  tasks: AgentOfficeTask[],
  globallyPaused: boolean,
): AgentOfficeState {
  const ownTasks = tasks.filter((task) => task.agent_id === agent.id);
  const runningTask = ownTasks.find((task) => task.status === 'running') ?? null;
  const queuedTask = ownTasks.find((task) => task.status === 'queued') ?? null;
  const latestTask = ownTasks[0] ?? null;
  const task = runningTask ?? queuedTask ?? latestTask;

  if (globallyPaused) {
    return { kind: 'paused', label: 'PAUSED', moving: false, task, reason: 'global_pause' };
  }

  if (agent.enabled !== 1 || agent.status.toLowerCase() === 'paused') {
    return { kind: 'paused', label: 'PAUSED', moving: false, task, reason: 'agent_disabled' };
  }

  if (runningTask?.task_type === 'dry_run') {
    return { kind: 'heartbeat', label: 'HEARTBEAT', moving: false, task: runningTask, reason: null };
  }

  if (runningTask && ['beacon_snapshot', 'pulse_digest', 'closer_digest', 'relay_handover_digest', 'signal_review_digest', 'studio_readiness_digest', 'scout_source_readiness_digest', 'lens_evidence_digest', 'echo_draft_digest', 'orbit_queue_audit'].includes(runningTask.task_type)) {
    return { kind: 'working', label: 'WORKING', moving: true, task: runningTask, reason: null };
  }

  if (queuedTask) {
    return { kind: 'queued', label: 'QUEUED', moving: false, task: queuedTask, reason: null };
  }

  return { kind: 'standby', label: 'STANDBY', moving: false, task, reason: null };
}
