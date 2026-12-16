import { describe, expect, it } from 'vitest';
import { getScheduledAgentTaskType, isAllowedAgentTask } from '../src/shared/taskPolicy';

describe('role-aware task policy', () => {
  it('maps BEACON analytics to a read-only workspace snapshot', () => {
    expect(getScheduledAgentTaskType('analytics')).toBe('beacon_snapshot');
    expect(isAllowedAgentTask('analytics', 'beacon_snapshot')).toBe(true);
  });
  it('maps PULSE follow-up to a read-only digest of customer-agreed dates', () => {
    expect(getScheduledAgentTaskType('follow_up')).toBe('pulse_digest');
    expect(isAllowedAgentTask('follow_up', 'pulse_digest')).toBe(true);
  });
  it('maps CLOSER sales support to a deterministic discovery summary', () => {
    expect(getScheduledAgentTaskType('sales_support')).toBe('closer_digest');
    expect(isAllowedAgentTask('sales_support', 'closer_digest')).toBe(true);
  });
  it('maps RELAY conversations to a verbatim owner-review handover digest', () => {
    expect(getScheduledAgentTaskType('conversations')).toBe('relay_handover_digest');
    expect(isAllowedAgentTask('conversations', 'relay_handover_digest')).toBe(true);
  });
  it('maps SIGNAL qualification to a read-only score consistency review', () => {
    expect(getScheduledAgentTaskType('qualification')).toBe('signal_review_digest');
    expect(isAllowedAgentTask('qualification', 'signal_review_digest')).toBe(true);
  });
  it('maps STUDIO proposals to a read-only proposal readiness digest', () => {
    expect(getScheduledAgentTaskType('proposals')).toBe('studio_readiness_digest');
    expect(isAllowedAgentTask('proposals', 'studio_readiness_digest')).toBe(true);
  });
  it('maps SCOUT lead discovery to a source-registry readiness assessment', () => {
    expect(getScheduledAgentTaskType('lead_discovery')).toBe('scout_source_readiness_digest');
    expect(isAllowedAgentTask('lead_discovery', 'scout_source_readiness_digest')).toBe(true);
  });
  it('maps LENS research to a saved-source evidence audit', () => {
    expect(getScheduledAgentTaskType('research')).toBe('lens_evidence_digest');
    expect(isAllowedAgentTask('research', 'lens_evidence_digest')).toBe(true);
  });
  it('maps ECHO outreach to permission-gated internal draft preparation', () => {
    expect(getScheduledAgentTaskType('outreach')).toBe('echo_draft_digest');
    expect(isAllowedAgentTask('outreach', 'echo_draft_digest')).toBe(true);
  });
  it('maps ORBIT manager to a read-only scheduler queue audit', () => {
    expect(getScheduledAgentTaskType('manager')).toBe('orbit_queue_audit');
    expect(isAllowedAgentTask('manager', 'orbit_queue_audit')).toBe(true);
  });
  it('rejects role/task mismatches and unknown roles', () => {
    expect(getScheduledAgentTaskType('unknown')).toBe(null);
    expect(isAllowedAgentTask('unknown', 'dry_run')).toBe(false);
    expect(isAllowedAgentTask('research', 'scout_source_readiness_digest')).toBe(false);
    expect(isAllowedAgentTask('lead_discovery', 'lens_evidence_digest')).toBe(false);
    expect(isAllowedAgentTask('outreach', 'relay_handover_digest')).toBe(false);
    expect(isAllowedAgentTask('conversations', 'echo_draft_digest')).toBe(false);
    expect(isAllowedAgentTask('proposals', 'closer_digest')).toBe(false);
    expect(isAllowedAgentTask('manager', 'lead_discovery')).toBe(false);
    expect(isAllowedAgentTask('manager', 'echo_draft_digest')).toBe(false);
    expect(isAllowedAgentTask('outreach', 'orbit_queue_audit')).toBe(false);
    expect(isAllowedAgentTask('outreach', 'send_message')).toBe(false);
  });
});
