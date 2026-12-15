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

/**
 * Fail-closed task policy. Phase 4 intentionally permits only the inert
 * scheduler heartbeat for known agent roles. Role-specific capabilities must
 * be added here only alongside their own handler and policy tests.
 */
export function isAllowedAgentTask(role: string, taskType: string): boolean {
  return KNOWN_AGENT_ROLES.has(role) && taskType === 'dry_run';
}
