import { describe, expect, it } from 'vitest';
import { buildPulseReport, type PulseFollowUpRecord } from '../src/shared/pulse';

const record = (id:string, date:string):PulseFollowUpRecord => ({
  discovery_record_id:id, business_id:'biz-'+id, business_name:'Cafe '+id,
  interaction_date:'2026-12-10', next_step:'Owner to review the notes', follow_up_on:date, reviewed_at:null,
});

describe('PULSE read-only follow-up report', () => {
  it('classifies overdue, due-today and upcoming dates without writing tasks', () => {
    const report = buildPulseReport([
      record('old','2026-12-14'), record('today','2026-12-15'), record('future','2026-12-20'),
    ], '2026-12-15');
    expect(report.total).toBe(3);
    expect(report.overdue).toBe(1);
    expect(report.due_today).toBe(1);
    expect(report.upcoming).toBe(1);
    expect(report.notes.join(' ')).toContain('creates no additional reminder or task');
  });

  it('does not infer dates or include malformed date strings', () => {
    const report = buildPulseReport([record('invalid','next week')], '2026-12-15');
    expect(report.total).toBe(0);
    expect(report.reminders).toHaveLength(0);
  });

  it('keeps reviewed reminders visible but removes them from open due counters', () => {
    const report = buildPulseReport([
      {...record('old','2026-12-14'),reviewed_at:'2026-12-15T08:00:00.000Z'},
      record('today','2026-12-15'),
      record('future','2026-12-20'),
    ], '2026-12-15');
    expect(report.total).toBe(3);
    expect(report.reviewed).toBe(1);
    expect(report.overdue).toBe(0);
    expect(report.due_today).toBe(1);
    expect(report.upcoming).toBe(1);
    expect(report.reminders[0].reviewed_at).toBe('2026-12-15T08:00:00.000Z');
    expect(report.notes.join(' ')).toContain('does not confirm a customer contact');
  });

  it('rejects an invalid report reference date', () => {
    expect(() => buildPulseReport([], '15-12-2026')).toThrow('INVALID_AS_OF_DATE');
  });
});
