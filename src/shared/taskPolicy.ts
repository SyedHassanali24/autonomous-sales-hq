const KNOWN_AGENT_ROLES = new Set([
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
]);

export type ScheduledAgentTaskType = 'dry_run' | 'beacon_snapshot';

/**
 * Fail-closed role-to-task map.
 * BEACON is the first role-specific handler: a database-read-only snapshot.
 * All other roles retain the inert dry-run heartbeat until their own handlers
 * and policy tests are implemented.
 */
export function getScheduledAgentTaskType(role: string): ScheduledAgentTaskType | null {
  if (!KNOWN_AGENT_ROLES.has(role)) return null;
  return role === 'analytics' ? 'beacon_snapshot' : 'dry_run';
}

export function isAllowedAgentTask(role: string, taskType: string): boolean {
  if (!KNOWN_AGENT_ROLES.has(role)) return false;
  if (taskType === 'dry_run') return true;
  return role === 'analytics' && taskType === 'beacon_snapshot';
}
