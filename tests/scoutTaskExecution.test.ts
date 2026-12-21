import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const scout = readFileSync(new URL('../src/shared/scout.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');

describe('SCOUT scheduled source-registry readiness digest', () => {
  const loaderStart = worker.indexOf('async function loadScoutSourceReadiness');
  const loaderEnd = worker.indexOf('async function loadStudioReadinessDigest', loaderStart);
  const loader = worker.slice(loaderStart, loaderEnd);
  const handlerStart = worker.indexOf('async function runScheduledAgentTask');
  const handlerEnd = worker.indexOf('async function runScheduler', handlerStart);
  const handler = worker.slice(handlerStart, handlerEnd);

  it('reads only source-registry metadata and makes no external requests', () => {
    expect(loader).toContain('SELECT id,name,source_type,base_url,terms_url,access_method');
    expect(loader).toContain('FROM source_registry ORDER BY name ASC');
    expect(loader).toContain('buildScoutSourceReadiness(result.results||[],generatedAt.toISOString())');
    expect(loader).not.toMatch(/fetch\s*\(|\.run\s*\(|\.batch\s*\(/i);
    expect(loader).not.toMatch(/\b(?:INSERT|UPDATE|DELETE|REPLACE)\s+(?:INTO\s+)?/i);
  });

  it('maps SCOUT task type only to lead_discovery role', () => {
    expect(policy).toContain("if (role === 'lead_discovery') return 'scout_source_readiness_digest';");
    expect(handler).toContain("task.task_type==='scout_source_readiness_digest'");
    expect(worker).toContain("t.task_type='scout_source_readiness_digest' AND a.role='lead_discovery'");
  });

  it('requires an owner-reviewed documented API and recorded HTTPS terms for automation readiness', () => {
    expect(scout).toContain("source.status==='approved'");
    expect(scout).toContain("source.access_method==='documented_api'");
    expect(scout).toContain('normalizeCredentialFreeHttpsUrl(source.base_url)!==null');
    expect(scout).toContain('normalizeCredentialFreeHttpsUrl(source.terms_url)!==null');
    expect(scout).toContain('!!source.approved_by_member_id');
    expect(scout).toContain('!!source.reviewed_at');
    expect(scout).toContain('!!source.review_notes?.trim()');
  });

  it('does not fetch sources or create leads', () => {
    expect(scout).toContain('does not fetch source websites or APIs');
    expect(scout).toContain('No lead is discovered or added');
    expect(handler).toContain('ai_calls:0');
    expect(handler).toContain('outbound_messages:0');
  });
});
