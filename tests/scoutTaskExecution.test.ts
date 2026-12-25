import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const scout = readFileSync(new URL('../src/shared/scout.ts', import.meta.url), 'utf8');
const policy = readFileSync(new URL('../src/shared/taskPolicy.ts', import.meta.url), 'utf8');
const quota = readFileSync(new URL('../src/shared/scoutQuota.ts', import.meta.url), 'utf8');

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

  it('places the only live SCOUT query behind Owner, global pause, agent, source and explicit adapter gates',()=>{
    const routeStart=worker.indexOf("api.post('/agents/scout/sources/:id/run'");
    const routeEnd=worker.indexOf("api.post('/agents/scout/candidates/:id/review'",routeStart);
    const route=worker.slice(routeStart,routeEnd);
    expect(route).toContain("actor.role!=='owner'");
    expect(route).toContain("settingValue(c.env.DB,'agents_globally_paused')");
    expect(route).toContain("agent.enabled!==1 || agent.status!=='dry_run'");
    expect(route).toContain('isScoutOverpassSource(sourceRow)');
    expect(route.indexOf("INSERT INTO audit_log")).toBeLessThan(route.indexOf('fetchScoutOverpassCandidates(fetch)'));
    expect(route.lastIndexOf("settingValue(c.env.DB,'agents_globally_paused')")).toBeLessThan(route.indexOf('fetchScoutOverpassCandidates(fetch)'));
  });

  it('requires independent public HTTPS evidence and one-time Owner review before verifying a candidate',()=>{
    const reviewStart=worker.indexOf("api.post('/agents/scout/candidates/:id/review'");
    const reviewEnd=worker.indexOf("api.post('/agents/scout/candidates/:id/import'",reviewStart);
    const review=worker.slice(reviewStart,reviewEnd);
    expect(review).toContain("actor.role!=='owner'");
    expect(review).toContain("reviewStatus!=='verified' && reviewStatus!=='rejected'");
    expect(review).toContain('normalizeIndependentScoutEvidenceUrl(body.verification_url)');
    expect(review).toContain("review_status='unverified'");
    expect(review).toContain("'scout_candidate_reviewed'");
    expect(review).toContain('review_note:reviewNote');
  });

  it('revalidates the stored independent evidence before Owner-only CRM import',()=>{
    const importStart=worker.indexOf("api.post('/agents/scout/candidates/:id/import'");
    const importEnd=worker.indexOf("api.get('/proposals'",importStart);
    const route=worker.slice(importStart,importEnd);
    expect(route).toContain("actor.role!=='owner'");
    expect(route).toContain("candidate.review_status!=='verified'");
    expect(route).toContain('normalizeIndependentScoutEvidenceUrl(reviewEvidence.verification_url)');
    expect(route).toContain("INSERT INTO businesses");
    expect(route).toContain("INSERT INTO sources");
    expect(route).toContain('contact_permissions_created:0');
    expect(route).toContain('outbound_messages:0');
    expect(route).not.toMatch(/INSERT INTO (contacts|contact_permissions|messages|proposals)/);
  });

  it('preserves specific provider response-body and stream-read failure codes in run history',()=>{
    const routeStart=worker.indexOf("api.post('/agents/scout/sources/:id/run'");
    const routeEnd=worker.indexOf("api.post('/agents/scout/candidates/:id/review'",routeStart);
    const route=worker.slice(routeStart,routeEnd);
    expect(route).toContain("'SCOUT_PROVIDER_BODY_MISSING'");
    expect(route).toContain("'SCOUT_PROVIDER_READ_FAILED'");
  });

  it('reserves one request per minute and the daily source quota atomically before fetch',()=>{
    const routeStart=worker.indexOf("api.post('/agents/scout/sources/:id/run'");
    const routeEnd=worker.indexOf("api.post('/agents/scout/candidates/:id/review'",routeStart);
    const route=worker.slice(routeStart,routeEnd);
    expect(route).toContain('SCOUT_QUOTA_RESERVATION_SQL');
    expect(quota).toContain('INSERT INTO scout_source_daily_usage');
    expect(quota).toContain('WHERE EXISTS (SELECT 1 FROM source_registry WHERE id=? AND daily_limit BETWEEN 1 AND 10)');
    expect(quota).toContain('request_count<(SELECT daily_limit FROM source_registry');
    expect(quota).toContain('last_requested_at<=?');
    expect(route).toContain("Math.min(10,sourceRow.daily_limit)");
    expect(route).toContain('SCOUT_MINUTE_QUOTA_EXHAUSTED');
    expect(route).toContain('SCOUT_DAILY_QUOTA_EXHAUSTED');
  });

  it('stores only unverified candidate records and never auto-creates CRM businesses, contacts or permissions',()=>{
    const routeStart=worker.indexOf("api.post('/agents/scout/sources/:id/run'");
    const routeEnd=worker.indexOf("api.post('/agents/scout/candidates/:id/review'",routeStart);
    const route=worker.slice(routeStart,routeEnd);
    expect(route).toContain('INSERT INTO scout_candidates');
    expect(route).toContain("'unverified'");
    expect(route).toContain('crm_businesses_created:0');
    expect(route).toContain('contacts_created:0');
    expect(route).toContain('contact_permissions_created:0');
    expect(route).not.toMatch(/INSERT INTO (businesses|contacts|contact_permissions)/);
    expect(route).not.toContain('outbound_messages:1');
  });

  it('allows adapter enablement only after exact source approval and disables it when a source is downgraded',()=>{
    const enableStart=worker.indexOf("api.patch('/compliance/sources/:id/scout-adapter'");
    const enableEnd=worker.indexOf("api.get('/agents/scout/candidates'",enableStart);
    const enable=worker.slice(enableStart,enableEnd);
    expect(enable).toContain("actor.role!=='owner'");
    expect(enable).toContain('isScoutOverpassSource(source)');
    expect(enable).toContain('SCOUT_OVERPASS_ADAPTER_ID');
    const reviewStart=worker.indexOf("api.patch('/compliance/sources/:id'");
    const reviewEnd=worker.indexOf("api.patch('/compliance/sources/:id/scout-adapter'",reviewStart);
    expect(worker.slice(reviewStart,reviewEnd)).toContain("adapter_enabled=CASE WHEN ?='approved' AND ?=1 AND ?>0 THEN adapter_enabled ELSE 0 END");
  });
});
