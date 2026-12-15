import { describe, expect, it } from 'vitest';
import { canSendOutbound } from '../src/shared/compliance';

const allowed = {
  consentRecorded: true,
  evidenceRef: 'inbound-form:lead-123',
  consentCurrent: true,
  optedOut: false,
  suppressed: false,
  ownerApproved: true,
};

describe('outbound permission gate', () => {
  it('allows a fully evidenced and approved action', () => {
    expect(canSendOutbound(allowed)).toBe(true);
  });

  it('fails closed when evidence or approval is missing', () => {
    expect(canSendOutbound({ ...allowed, ownerApproved: false })).toBe(false);
    expect(canSendOutbound({ ...allowed, evidenceRef: null })).toBe(false);
    expect(canSendOutbound({ ...allowed, optedOut: true })).toBe(false);
    expect(canSendOutbound({ ...allowed, suppressed: true })).toBe(false);
  });
});