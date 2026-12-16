import { describe, expect, it } from 'vitest';
import { getScheduledAgentTaskType, isAllowedAgentTask } from '../src/shared/taskPolicy';

describe('role-aware task policy', () => {
  it('maps BEACON analytics to a bounded read-only snapshot task', () => {
    expect(getScheduledAgentTaskType('analytics')).toBe('beacon_snapshot');
    expect(isAllowedAgentTask('analytics', 'beacon_snapshot')).toBe(true);
  });

  it('maps PULSE follow-up to a read-only digest of customer-agreed dates', () => {
    expect(getScheduledAgentTaskType('follow_up')).toBe('pulse_digest');
    expect(isAllowedAgentTask('follow_up', 'pulse_digest')).toBe(true);
  });

  it('maps LENS research to a read-only source evidence digest', () => {
    expect(getScheduledAgentTaskType('research')).toBe('lens_evidence_digest');
    expect(isAllowedAgentTask('research', 'lens_evidence_digest')).toBe(true);
  });

  it('maps SCOUT lead discovery to a read-only source readiness digest', () => {
    expect(getScheduledAgentTaskType('lead_discovery')).toBe('scout_source_readiness_digest');
    expect(isAllowedAgentTask('lead_discovery', 'scout_source_readiness_digest')).toBe(true);
  });

  it('maps STUDIO proposals to a read-only proposal readiness digest', () => {
    expect(getScheduledAgentTaskType('proposals')).toBe('studio_readiness_digest');
    expect(isAllowedAgentTask('proposals', 'studio_readiness_digest')).toBe(true);
  });

  it('maps SIGNAL qualification to a read-only score review digest', () => {
    expect(getScheduledAgentTaskType('qualification')).toBe('signal_review_digest');
    expect(isAllowedAgentTask('qualification', 'signal_review_digest')).toBe(true);
  });

  it('maps RELAY conversations to a verbatim owner-review handover digest', () => {
    expect(getScheduledAgentTaskType('conversations')).toBe('relay_handover_digest');
    expect(isAllowedAgentTask('conversations', 'relay_handover_digest')).toBe(true);
  });

  it('maps CLOSER sales support to a deterministic discovery summary', () => {
    expect(getScheduledAgentTaskType('sales_support')).toBe('closer_digest');
    expect(isAllowedAgentTask('sales_support', 'closer_digest')).toBe(true);
  });

  it('keeps roles without a bounded internal handler on the dry-run heartbeat', () => {
    expect(getScheduledAgentTaskType('manager')).toBe('dry_run');
    expect(getScheduledAgentTaskType('research')).toBe('dry_run');
    expect(isAllowedAgentTask('manager', 'dry_run')).toBe(true);
    expect(isAllowedAgentTask('research', 'dry_run')).toBe(true);
  });

  it('allows legacy dry-run tasks while rejecting role/task mismatches', () => {
    expect(isAllowedAgentTask('analytics', 'dry_run')).toBe(true);
    expect(isAllowedAgentTask('qualification', 'dry_run')).toBe(true);
    expect(isAllowedAgentTask('manager', 'beacon_snapshot')).toBe(false);
    expect(isAllowedAgentTask('research', 'beacon_snapshot')).toBe(false);
    expect(isAllowedAgentTask('analytics', 'pulse_digest')).toBe(false);
    expect(isAllowedAgentTask('sales_support', 'pulse_digest')).toBe(false);
    expect(isAllowedAgentTask('follow_up', 'closer_digest')).toBe(false);
    expect(isAllowedAgentTask('analytics', 'closer_digest')).toBe(false);
    expect(isAllowedAgentTask('outreach', 'relay_handover_digest')).toBe(false);
    expect(isAllowedAgentTask('conversations', 'closer_digest')).toBe(false);
    expect(isAllowedAgentTask('qualification', 'closer_digest')).toBe(false);
    expect(isAllowedAgentTask('sales_support', 'signal_review_digest')).toBe(false);
    expect(isAllowedAgentTask('outreach', 'studio_readiness_digest')).toBe(false);
    expect(isAllowedAgentTask('proposals', 'closer_digest')).toBe(false);
    expect(isAllowedAgentTask('research', 'scout_source_readiness_digest')).toBe(false);
    expect(isAllowedAgentTask('lead_discovery', 'studio_readiness_digest')).toBe(false);
    expect(isAllowedAgentTask('research', 'scout_source_readiness_digest')).toBe(false);
    expect(isAllowedAgentTask('lead_discovery', 'lens_evidence_digest')).toBe(false);
    expect(isAllowedAgentTask('lead_discovery', 'lens_evidence_digest')).toBe(false);
    expect(isAllowedAgentTask('research', 'scout_source_readiness_digest')).toBe(false);
  });

  it('fails closed for unknown roles and unimplemented task types', () => {
    expect(getScheduledAgentTaskType('unknown')).toBe(null);
    expect(isAllowedAgentTask('unknown', 'dry_run')).toBe(false);
    expect(isAllowedAgentTask('manager', 'lead_discovery')).toBe(false);
    expect(isAllowedAgentTask('qualification', 'score_lead')).toBe(false);
    expect(isAllowedAgentTask('outreach', 'send_message')).toBe(false);
  });
});
