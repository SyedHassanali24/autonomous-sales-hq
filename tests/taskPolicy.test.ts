import { describe, expect, it } from 'vitest';
import { isAllowedAgentTask } from '../src/shared/taskPolicy';

describe('ORBIT task policy', () => {
  it('allows the inert dry-run heartbeat for known agent roles', () => {
    expect(isAllowedAgentTask('manager', 'dry_run')).toBe(true);
    expect(isAllowedAgentTask('qualification', 'dry_run')).toBe(true);
    expect(isAllowedAgentTask('analytics', 'dry_run')).toBe(true);
  });

  it('fails closed for unknown roles and every unimplemented task type', () => {
    expect(isAllowedAgentTask('unknown', 'dry_run')).toBe(false);
    expect(isAllowedAgentTask('manager', 'lead_discovery')).toBe(false);
    expect(isAllowedAgentTask('qualification', 'score_lead')).toBe(false);
    expect(isAllowedAgentTask('outreach', 'send_message')).toBe(false);
  });
});
