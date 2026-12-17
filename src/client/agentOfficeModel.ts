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
  completed_at?: string | null;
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

export type OfficeRect = { x:number; y:number; width:number; height:number };

/** Build a smooth route from an agent desk to the shared table using live responsive layout coordinates. */
export function buildOfficeTravelPath(station:OfficeRect, hub:OfficeRect):string {
  const sx=station.x+station.width/2, sy=station.y+station.height/2;
  const hx=hub.x+hub.width/2, hy=hub.y+hub.height/2;
  const dx=hx-sx, dy=hy-sy;
  if(Math.abs(dx)>=Math.abs(dy)) {
    const direction=dx>=0?1:-1;
    const x1=direction>0?station.x+station.width:station.x;
    const x2=direction>0?hub.x:hub.x+hub.width;
    const y2=Math.max(hub.y+14,Math.min(hub.y+hub.height-14,sy));
    const bend=Math.max(24,Math.abs(x2-x1)*0.42);
    return `M ${x1.toFixed(1)} ${sy.toFixed(1)} C ${(x1+direction*bend).toFixed(1)} ${sy.toFixed(1)}, ${(x2-direction*bend).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  const direction=dy>=0?1:-1;
  const y1=direction>0?station.y+station.height:station.y;
  const y2=direction>0?hub.y:hub.y+hub.height;
  const x2=Math.max(hub.x+14,Math.min(hub.x+hub.width-14,sx));
  const bend=Math.max(24,Math.abs(y2-y1)*0.42);
  return `M ${sx.toFixed(1)} ${y1.toFixed(1)} C ${sx.toFixed(1)} ${(y1+direction*bend).toFixed(1)}, ${x2.toFixed(1)} ${(y2-direction*bend).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}
export type AgentOfficeState = {
  kind: 'working' | 'returning' | 'heartbeat' | 'queued' | 'paused' | 'blocked' | 'standby' | 'stale';
  label: 'WORKING' | 'RETURNING' | 'HEARTBEAT' | 'QUEUED' | 'PAUSED' | 'BLOCKED' | 'STANDBY' | 'SYNC STALE';
  moving: boolean;
  task: AgentOfficeTask | null;
  reason: 'global_pause' | 'agent_disabled' | 'task_role_mismatch' | 'stale_snapshot' | null;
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
  snapshotFresh = true,
  nowMs = Date.now(),
  returnWindowMs = 12_000,
): AgentOfficeState {
  if (!snapshotFresh) {
    return { kind: 'stale', label: 'SYNC STALE', moving: false, task: null, reason: 'stale_snapshot' };
  }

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

  const expectedTask = ROLE_TASKS[agent.role.trim().toLowerCase()];

  if (runningTask) {
    if (runningTask.task_type === 'dry_run') {
      return { kind: 'heartbeat', label: 'HEARTBEAT', moving: false, task: runningTask, reason: null };
    }
    if (expectedTask === runningTask.task_type) {
      return { kind: 'working', label: 'WORKING', moving: true, task: runningTask, reason: null };
    }
    return { kind: 'blocked', label: 'BLOCKED', moving: false, task: runningTask, reason: 'task_role_mismatch' };
  }

  if (queuedTask) {
    if (queuedTask.task_type === 'dry_run' || expectedTask === queuedTask.task_type) {
      return { kind: 'queued', label: 'QUEUED', moving: false, task: queuedTask, reason: null };
    }
    return { kind: 'blocked', label: 'BLOCKED', moving: false, task: queuedTask, reason: 'task_role_mismatch' };
  }

  const completedAt = latestTask?.status === 'succeeded' && latestTask.task_type === expectedTask && latestTask.completed_at
    ? Date.parse(latestTask.completed_at)
    : Number.NaN;
  const completionAge = nowMs - completedAt;
  if (Number.isFinite(completedAt) && completionAge >= 0 && completionAge <= returnWindowMs) {
    return { kind: 'returning', label: 'RETURNING', moving: true, task: latestTask, reason: null };
  }

  return { kind: 'standby', label: 'STANDBY', moving: false, task, reason: null };
}
