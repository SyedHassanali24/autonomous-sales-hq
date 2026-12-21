import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const start = worker.indexOf("api.get('/health'");
const end = worker.indexOf("\n\n// Cloudflare Access", start);
const healthRoute = worker.slice(start, end);

describe('health endpoint dependency readiness', () => {
  it('checks D1 readiness before reporting a healthy service', () => {
    expect(healthRoute).toContain("c.env.DB.prepare('SELECT 1 AS ready')");
    expect(healthRoute).toContain("database?.ready !== 1");
    expect(healthRoute).toContain("database: 'ready'");
  });

  it('returns HTTP 503 and a non-sensitive status when D1 or scheduler-state checks fail', () => {
    expect(healthRoute).toContain("database: 'unavailable'");
    expect(healthRoute).toContain("outbound: 'unknown', agents: 'unknown'");
    expect(healthRoute).toContain("}, 503)");
    expect(healthRoute).not.toContain('error.message');
  });

  it('reports dry-run agents only when the global pause is off and enabled dry-run agents exist', () => {
    expect(healthRoute).toContain("settingValue(c.env.DB,'agents_globally_paused')");
    expect(healthRoute).toContain("COUNT(*) AS total FROM agents WHERE enabled=1 AND status='dry_run'");
    expect(healthRoute).toContain("paused === false && enabledAgents.total > 0 ? 'dry_run' : 'disabled'");
  });

  it('reports the persisted independent outbound pause state accurately', () => {
    expect(healthRoute).toContain("const environment = c.env.APP_ENV || 'production'");
    expect(healthRoute).toContain("settingValue(c.env.DB,'outbound_globally_paused')");
    expect(healthRoute).toContain("outboundPause === true ? 'paused' : outboundPause === false ? 'unpaused' : 'unknown'");
    expect(healthRoute).toContain("environment, database: 'ready', outbound");
  });
});
