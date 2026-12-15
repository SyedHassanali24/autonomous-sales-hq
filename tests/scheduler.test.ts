import { describe, expect, it } from 'vitest';
import { getDailyScheduleState, isValidTimeZone, retryDelayMinutes } from '../src/shared/scheduler';

describe('daily agent schedules', () => {
  it('converts UTC into Asia/Karachi local time', () => {
    const state = getDailyScheduleState(new Date('2026-12-15T04:00:00.000Z'), 'Asia/Karachi', '09:00');
    expect(state.localDate).toBe('2026-12-15');
    expect(state.localTime).toBe('09:00');
    expect(state.due).toBe(true);
  });

  it('does not schedule before the configured local wake time', () => {
    const state = getDailyScheduleState(new Date('2026-12-15T03:59:00.000Z'), 'Asia/Karachi', '09:00');
    expect(state.localTime).toBe('08:59');
    expect(state.due).toBe(false);
  });

  it('validates time zones and applies bounded retry backoff', () => {
    expect(isValidTimeZone('Asia/Karachi')).toBe(true);
    expect(isValidTimeZone('Invalid/Timezone')).toBe(false);
    expect(retryDelayMinutes(1)).toBe(5);
    expect(retryDelayMinutes(2)).toBe(10);
    expect(retryDelayMinutes(5)).toBe(60);
  });
});