import { describe, expect, it } from 'vitest';
import { formatKarachiDateTimeLocal, karachiDateOnly, parseKarachiDateTimeLocal } from '../src/shared/karachiDateTime';
describe('Karachi payment datetime handling',()=>{
 it('converts Karachi wall time to UTC and back without browser timezone dependence',()=>{const utc=parseKarachiDateTimeLocal('2026-12-17T10:15');expect(utc).toBe('2026-12-17T05:15:00.000Z');expect(formatKarachiDateTimeLocal(utc!)).toBe('2026-12-17T10:15');});
 it('handles local midnight crossing the UTC date boundary',()=>{const utc=parseKarachiDateTimeLocal('2026-12-17T00:10');expect(utc).toBe('2026-12-16T19:10:00.000Z');expect(formatKarachiDateTimeLocal(utc!)).toBe('2026-12-17T00:10');});
 it('rejects impossible calendar dates and malformed values',()=>{expect(parseKarachiDateTimeLocal('2026-02-31T10:00')).toBeNull();expect(parseKarachiDateTimeLocal('2026-12-17T24:00')).toBeNull();expect(parseKarachiDateTimeLocal('bad')).toBeNull();});
 it('returns blank for invalid UTC values',()=>expect(formatKarachiDateTimeLocal('not-a-date')).toBe(''));
});

describe('Karachi proposal calendar date',()=>{
 it('uses the Pakistan date when UTC is still on the previous day',()=>{
  expect(karachiDateOnly(new Date('2026-12-17T19:00:00.000Z'))).toBe('2026-12-18');
 });
 it('keeps the Pakistan date through its local end of day',()=>{
  expect(karachiDateOnly(new Date('2026-12-18T18:59:59.000Z'))).toBe('2026-12-18');
 });
});
