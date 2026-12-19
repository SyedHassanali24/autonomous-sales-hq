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

export type ScheduledAgentTaskType = 'dry_run' | 'beacon_snapshot' | 'pulse_digest' | 'closer_digest' | 'relay_handover_digest' | 'signal_review_digest' | 'studio_readiness_digest' | 'scout_source_readiness_digest' | 'lens_evidence_digest' | 'echo_draft_digest' | 'orbit_queue_audit';

/**
 * Fail-closed role-to-task map.
 * BEACON performs read-only workspace reporting; PULSE summarizes only
 * previously agreed follow-up dates; CLOSER summarizes saved discovery facts.
 * SIGNAL rechecks saved score arithmetic/evidence completeness; STUDIO reviews
 * explicit proposal-request readiness without creating a proposal; SCOUT checks
 * the source registry; LENS audits saved evidence; ECHO drafts internally only;
 * ORBIT audits the scheduler queue. Every task is bounded and role-specific.
 * Unknown role/task combinations fail closed.
 */
export function getScheduledAgentTaskType(role: string): ScheduledAgentTaskType | null {
  if (!KNOWN_AGENT_ROLES.has(role)) return null;
  if (role === 'analytics') return 'beacon_snapshot';
  if (role === 'follow_up') return 'pulse_digest';
  if (role === 'sales_support') return 'closer_digest';
  if (role === 'conversations') return 'relay_handover_digest';
  if (role === 'qualification') return 'signal_review_digest';
  if (role === 'proposals') return 'studio_readiness_digest';
  if (role === 'lead_discovery') return 'scout_source_readiness_digest';
  if (role === 'research') return 'lens_evidence_digest';
  if (role === 'outreach') return 'echo_draft_digest';
  if (role === 'manager') return 'orbit_queue_audit';
  return 'dry_run';
}

export function isAllowedAgentTask(role: string, taskType: string): boolean {
  if (!KNOWN_AGENT_ROLES.has(role)) return false;
  if (taskType === 'dry_run') return true;
  if (role === 'analytics' && taskType === 'beacon_snapshot') return true;
  if (role === 'follow_up' && taskType === 'pulse_digest') return true;
  if (role === 'sales_support' && taskType === 'closer_digest') return true;
  if (role === 'conversations' && taskType === 'relay_handover_digest') return true;
  if (role === 'qualification' && taskType === 'signal_review_digest') return true;
  if (role === 'proposals' && taskType === 'studio_readiness_digest') return true;
  if (role === 'lead_discovery' && taskType === 'scout_source_readiness_digest') return true;
  if (role === 'research' && taskType === 'lens_evidence_digest') return true;
  if (role === 'outreach' && taskType === 'echo_draft_digest') return true;
  return role === 'manager' && taskType === 'orbit_queue_audit';
}
