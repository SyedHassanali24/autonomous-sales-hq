import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

function routeBlock(start: string, end: string): string {
  const startAt = worker.indexOf(start);
  const endAt = worker.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Could not locate route block: ${start}`);
  return worker.slice(startAt, endAt);
}

describe('BEACON read-only workspace report', () => {
  const reportRoute = routeBlock(
    "api.get('/agents/beacon/report'",
    "api.get('/agents'",
  );

  it('uses authenticated workspace roles and remains an explicit read-only endpoint', () => {
    expect(reportRoute).toContain("permits(member,['owner','admin','operator','viewer'])");
    expect(reportRoute).toContain("mode:'read_only'");
    expect(reportRoute).not.toMatch(/\.run\s*\(|\.batch\s*\(/);
    expect(reportRoute).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|REPLACE)\s+(?:INTO\s+)?/i);
  });

  it('counts verified revenue only from owner-verified Won deals', () => {
    expect(reportRoute).toContain("status='won' AND verification_status='verified'");
    expect(reportRoute).toContain('verified_revenue');
    expect(reportRoute).toContain('generated_at:new Date().toISOString()');
  });

  it('does not expose an agent-run or external-contact action from the Analytics report', () => {
    const analyticsStart = app.indexOf("section==='Analytics'");
    const agentsStart = app.indexOf("section==='AI Agents'", analyticsStart);
    const analytics = app.slice(analyticsStart, agentsStart);
    expect(analytics).toContain('BEACON · Read-only reporting');
    expect(analytics).toContain('No AI calls, task creation, external research or customer contact.');
    expect(analytics).toContain('Refresh report');
    expect(analytics).not.toMatch(/run-now|scheduler\/resume|send-message|fetch\s*\(/i);
  });
});
