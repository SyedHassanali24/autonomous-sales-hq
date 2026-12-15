export interface DailyScheduleState {
  localDate: string;
  localTime: string;
  due: boolean;
}

export function getDailyScheduleState(now: Date, timeZone: string, wakeTime: string): DailyScheduleState {
  if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(wakeTime)) {
    throw new RangeError('Wake time must use HH:mm in 24-hour format.');
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const localDate = values.year + '-' + values.month + '-' + values.day;
  const localTime = values.hour + ':' + values.minute;
  return { localDate, localTime, due: localTime >= wakeTime };
}

export function isValidTimeZone(timeZone: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date()); return true; }
  catch { return false; }
}

export function retryDelayMinutes(attempt: number): number {
  if (!Number.isInteger(attempt) || attempt < 1) throw new RangeError('Attempt must be a positive integer.');
  return Math.min(60, 5 * (2 ** (attempt - 1)));
}