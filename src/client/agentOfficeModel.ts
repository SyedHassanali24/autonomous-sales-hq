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

const ROLE_TASKS: Record<string, string> = {
  manager: 'orbit_queue_audit',
  lead_discovery: 'scout_source_readiness_digest',
  research: 'lens_evidence_digest',
  qualification: 'signal_review_digest',
  outreach: 'echo_draft_digest',
  conversations: 'relay_handover_digest',
  sales_support: 'closer_digest',
  follow_up: 'pulse_digest',
  proposals: 'studio_readiness_digest',
  analytics: 'beacon_snapshot',
};

export type AgentOfficeState = {
  kind: 'working' | 'heartbeat' | 'queued' | 'paused' | 'blocked' | 'standby';
  label: 'WORKING' | 'HEARTBEAT' | 'QUEUED' | 'PAUSED' | 'BLOCKED' | 'STANDBY';
  moving: boolean;
  task: AgentOfficeTask | null;
  reason: 'global_pause' | 'agent_disabled' | 'task_role_mismatch' | null;
};

/**
 * Derive floor status only from persisted scheduler state.
 * Work markers move only when the task is explicitly allowed for the
 * assigned role. Dry-run heartbeats stay stationary; mismatches fail closed.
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

  if (runningTask) {
    const expectedTask = ROLE_TASKS[agent.role.trim().toLowerCase()];
    if (expectedTask === runningTask.task_type) {
      return { kind: 'working', label: 'WORKING', moving: true, task: runningTask, reason: null };
    }
    return { kind: 'blocked', label: 'BLOCKED', moving: false, task: runningTask, reason: 'task_role_mismatch' };
  }

  if (queuedTask) {
    const expectedTask = ROLE_TASKS[agent.role.trim().toLowerCase()];
    if (queuedTask.task_type === 'dry_run' || expectedTask === queuedTask.task_type) {
      return { kind: 'queued', label: 'QUEUED', moving: false, task: queuedTask, reason: null };
    }
    return { kind: 'blocked', label: 'BLOCKED', moving: false, task: queuedTask, reason: 'task_role_mismatch' };
  }

  return { kind: 'standby', label: 'STANDBY', moving: false, task, reason: null };
}
