import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const pulse = readFileSync(new URL('../src/shared/pulse.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');

function routeBlock(start: string, end: string): string {
  const startAt = worker.indexOf(start);
  const endAt = worker.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Could not locate route block: ${start}`);
  return worker.slice(startAt, endAt);
}

describe('PULSE scheduled follow-up digest stays internal and read-only', () => {
  const loaderStart = worker.indexOf('async function loadPulseReport');
  const loaderEnd = worker.indexOf('async function runScheduledAgentTask', loaderStart);
  const loader = worker.slice(loaderStart, loaderEnd);
  const pulseRoute = routeBlock("api.get('/agents/pulse/reminders'", "api.post('/agents/pulse/reminders/:discoveryId/review'");
  const reviewRoute = routeBlock("api.post('/agents/pulse/reminders/:discoveryId/review'", "api.post('/crm/businesses/:id/discoveries'");
  const taskHandler = worker.slice(worker.indexOf('async function runScheduledAgentTask'), worker.indexOf('async function runScheduler'));

  it('reads only each business latest discovery and its recorded follow-up date', () => {
    expect(loader).toContain('ROW_NUMBER() OVER (PARTITION BY d.business_id ORDER BY d.interaction_date DESC,d.created_at DESC,d.id DESC)');
    expect(loader).toContain('WHERE latest_discovery.row_num=1');
    expect(loader).toContain("event_type='pulse_follow_up_reviewed'");
    expect(loader).toContain('reviewed_followups.reviewed_at');
    expect(loader).toContain('buildPulseReport(result.results||[],asOf)');
    expect(loader).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
    expect(loader).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|REPLACE)\s+(?:INTO\s+)?/i);
  });

  it('uses the same read-only loader for the dashboard endpoint', () => {
    expect(pulseRoute).toContain('loadPulseReport(c.env.DB,new Date())');
    expect(pulseRoute).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
  });

  it('allows only an explicit, latest-discovery internal review with an audit trail', () => {
    expect(reviewRoute).toContain("permits(actor, ['owner','admin','operator'])");
    expect(reviewRoute).toContain('FOLLOW_UP_NOT_CURRENT');
    expect(reviewRoute).toContain("event_type='pulse_follow_up_reviewed'");
    expect(reviewRoute).toContain("INSERT INTO audit_log");
    expect(reviewRoute).toContain("review_type: 'internal_acknowledgement'");
    expect(reviewRoute).toContain('customer_contacted: false');
    expect(reviewRoute).toContain('contact_permission_changed: false');
    expect(reviewRoute).toContain('outbound_sent: false');
    expect(reviewRoute).not.toMatch(/contact_permissions|sendMessage|sendEmail|fetch\s*\(/i);
  });

  it('links internal follow-up reminders to the CRM profile without changing review or contact state', () => {
    const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');
    const followUps = app.slice(app.indexOf("{section==='Follow-ups'"), app.indexOf("{section==='Analytics'"));
    expect(followUps).toContain("['owner','admin','operator'].includes(myRole)");
    expect(followUps).toContain("onClick={()=>void openBusiness(item.business_id)}");
    expect(followUps).toContain('Open business profile');
    expect(followUps).toContain("onClick={()=>void reviewPulseReminder(item.discovery_record_id)}");
    expect(followUps).not.toContain('customer_contacted:true');
    expect(followUps).not.toContain('outbound_sent:true');
  });

  it('allows PULSE task execution only through the follow_up role mapping', () => {
    expect(taskHandler).toContain("task.task_type==='pulse_digest'");
    expect(worker).toContain("t.task_type='pulse_digest' AND a.role='follow_up'");
    expect(policy).toContain("if (role === 'follow_up') return 'pulse_digest';");
  });

  it('does not send or notify customers and does not create extra reminder tasks', () => {
    expect(taskHandler).toContain('No customer was notified.');
    expect(pulse).toContain('creates no additional reminder or task');
    expect(pulse).not.toMatch(/sendMessage|sendEmail|fetch\s*\(/i);
  });
});
