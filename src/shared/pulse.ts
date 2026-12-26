export type PulseFollowUpRecord = {
  discovery_record_id: string;
  business_id: string;
  business_name: string;
  interaction_date: string;
  next_step: string;
  follow_up_on: string;
  reviewed_at?: string | null;
};

export type PulseReminder = PulseFollowUpRecord & {
  status: 'upcoming' | 'due_today' | 'overdue';
};

export type PulseReport = {
  as_of: string;
  total: number;
  upcoming: number;
  due_today: number;
  overdue: number;
  reviewed: number;
  reminders: PulseReminder[];
  notes: string[];
};

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00.000Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Builds an internal-only view from the latest customer discovery per business. */
export function buildPulseReport(records: PulseFollowUpRecord[], asOf: string): PulseReport {
  if (!isIsoDate(asOf)) throw new Error('INVALID_AS_OF_DATE');
  const reminders = records
    .filter(record => isIsoDate(record.follow_up_on) && record.follow_up_on <= '9999-12-31')
    .map(record => ({
      ...record,
      status: record.follow_up_on < asOf ? 'overdue' as const : record.follow_up_on === asOf ? 'due_today' as const : 'upcoming' as const,
    }))
    .sort((a, b) => a.follow_up_on.localeCompare(b.follow_up_on) || a.business_name.localeCompare(b.business_name));
  return {
    as_of: asOf,
    total: reminders.length,
    upcoming: reminders.filter(item => !item.reviewed_at && item.status === 'upcoming').length,
    due_today: reminders.filter(item => !item.reviewed_at && item.status === 'due_today').length,
    overdue: reminders.filter(item => !item.reviewed_at && item.status === 'overdue').length,
    reviewed: reminders.filter(item => !!item.reviewed_at).length,
    reminders,
    notes: [
      'Read-only internal reminders derived from the latest recorded customer discovery per business.',
      'No date is invented; businesses without a customer-agreed follow-up date are omitted.',
      'This report creates no additional reminder or task and no customer is contacted or notified.',
      'A reviewed marker is internal bookkeeping only; it does not confirm a customer contact or change channel permission.',
    ],
  };
}
