import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildScoutSourceReadiness, type ScoutSourceRecord } from '../src/shared/scout';
import { karachiDateOnly } from '../src/shared/karachiDateTime';
import { SCOUT_OSM_ATTRIBUTION_URL } from '../src/shared/scoutOverpass';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const sourceContract = readFileSync(new URL('../docs/SCOUT_APPROVED_SOURCE_ADAPTER_CONTRACT.md', import.meta.url), 'utf8');
const clientApp = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

const makeSource=(overrides:Partial<ScoutSourceRecord> = {}):ScoutSourceRecord=>({
  id:'source-1',
  name:'Official Public API',
  source_type:'open_dataset',
  base_url:'https://api.example.com/v1',
  terms_url:'https://example.com/terms',
  access_method:'documented_api',
  status:'approved',
  automation_allowed:1,
  adapter_id:null,
  adapter_enabled:0,
  rate_limit_per_minute:2,
  daily_limit:40,
  review_notes:'Owner reviewed terms and permitted dataset use.',
  approved_by_member_id:'owner-1',
  reviewed_at:'2026-12-16T09:00:00.000Z',
  ...overrides,
});

describe('SCOUT read-only source readiness',()=>{
  it('marks only fully reviewed documented APIs as automation-ready',()=>{
    const report=buildScoutSourceReadiness([makeSource()],'2026-12-16T10:00:00.000Z');
    expect(report).toMatchObject({agent:'SCOUT',mode:'read_only',total_sources:1,approved_automation_ready:1,adapters_enabled:0,approved_manual_only:0,under_review:0,blocked:0});
    expect(report.items[0]).toMatchObject({state:'approved_automation_ready',base_url_recorded:true,terms_recorded:true,owner_review_recorded:true,automation_allowed:true,rate_limit_per_minute:2,daily_limit:40});
  });

  it('reports source automation approval separately from the explicit adapter toggle',()=>{
    const enabled=buildScoutSourceReadiness([
      makeSource({adapter_id:'osm_overpass_private_coffee_v1',adapter_enabled:1}),
      makeSource({id:'source-disabled',adapter_id:'osm_overpass_private_coffee_v1',adapter_enabled:0}),
    ],'2026-12-16T10:00:00.000Z');
    expect(enabled.adapters_enabled).toBe(1);
    expect(enabled.items.map(item=>item.adapter_status)).toEqual(['enabled','disabled']);
    expect(enabled.notes.join(' ')).toContain('Source approval does not enable an adapter');
  });

  it('keeps an approved manual-only source out of automation',()=>{
    const report=buildScoutSourceReadiness([makeSource({access_method:'manual_research',automation_allowed:0})],'2026-12-16T10:00:00.000Z');
    expect(report.approved_automation_ready).toBe(0);
    expect(report.approved_manual_only).toBe(1);
    expect(report.items[0].state).toBe('approved_manual_only');
  });

  it('keeps sources with invalid discovery quotas in manual-only readiness', () => {
    for (const overrides of [
      { rate_limit_per_minute: 0 },
      { rate_limit_per_minute: 61 },
      { daily_limit: 0 },
      { daily_limit: 1001 },
      { daily_limit: 1.5 },
    ]) {
      const report = buildScoutSourceReadiness([makeSource(overrides)], '2026-12-16T10:00:00.000Z');
      expect(report.approved_automation_ready).toBe(0);
      expect(report.approved_manual_only).toBe(1);
      expect(report.items[0].automation_allowed).toBe(false);
    }
  });

  it('does not promote incomplete API approvals to automation-ready',()=>{
    const report=buildScoutSourceReadiness([makeSource({terms_url:null,reviewed_at:null,approved_by_member_id:null,review_notes:''})],'2026-12-16T10:00:00.000Z');
    expect(report.approved_automation_ready).toBe(0);
    expect(report.approved_manual_only).toBe(1);
    expect(report.items[0].owner_review_recorded).toBe(false);
  });

  it('does not mark a credential-bearing legacy base URL as recorded or automation-ready',()=>{
    const report=buildScoutSourceReadiness([
      makeSource({base_url:'https://api-user:secret@example.com/v1'}),
    ],'2026-12-16T10:00:00.000Z');
    expect(report.approved_automation_ready).toBe(0);
    expect(report.approved_manual_only).toBe(1);
    expect(report.items[0]).toMatchObject({state:'approved_manual_only',base_url_recorded:false,automation_allowed:false,automation_configured:true});
  });

  it('does not mark a credential-bearing HTTPS terms URL as recorded or automation-ready',()=>{
    const report=buildScoutSourceReadiness([
      makeSource({terms_url:'https://api-user:secret@example.com/terms'}),
    ],'2026-12-16T10:00:00.000Z');
    expect(report.approved_automation_ready).toBe(0);
    expect(report.approved_manual_only).toBe(1);
    expect(report.items[0]).toMatchObject({state:'approved_manual_only',terms_recorded:false});
  });

  it('preserves under-review and blocked statuses',()=>{
    const report=buildScoutSourceReadiness([
      makeSource({id:'source-2',status:'under_review'}),
      makeSource({id:'source-3',status:'blocked'}),
    ],'2026-12-16T10:00:00.000Z');
    expect(report.under_review).toBe(1);
    expect(report.blocked).toBe(1);
    expect(report.items.map(item=>item.state)).toEqual(['under_review','blocked']);
  });

  it('never claims that any lead was discovered or any source was fetched',()=>{
    const report=buildScoutSourceReadiness([makeSource()],'2026-12-16T10:00:00.000Z');
    expect(report.notes.join(' ')).toContain('does not fetch source websites or APIs');
    expect(report.notes.join(' ')).toContain('No lead is discovered or added');
  });
});



describe('SCOUT attribution links', () => {
  it('links OpenStreetMap contributor credit and the ODbL licence to their official pages', () => {
    const attributionStart = clientApp.indexOf('<a href={SCOUT_OSM_ATTRIBUTION_URL}');
    expect(attributionStart).toBeGreaterThanOrEqual(0);
    const attribution = clientApp.slice(attributionStart, attributionStart + 800);
    expect(attribution).toContain('<a href={SCOUT_OSM_ATTRIBUTION_URL} target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>');
    expect(attribution).toContain('<a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">Open Database License (ODbL)</a>');
    expect(attribution).toContain('Verified status requires a separate source URL and Owner note.');
  });
});

describe('SCOUT daily quota calendar boundary', () => {
  it('uses the configured Karachi calendar date, not the UTC date, for daily usage buckets', () => {
    const routeStart = worker.indexOf("api.post('/agents/scout/sources/:id/run'");
    const routeEnd = worker.indexOf("api.patch('/compliance/sources/:id/scout-adapter'", routeStart);
    const route = worker.slice(routeStart, routeEnd);
    expect(route).toContain('const usageDate=karachiDateOnly(now);');
    expect(route).not.toContain('nowIso.slice(0,10)');
    expect(karachiDateOnly(new Date('2026-12-17T18:59:59.000Z'))).toBe('2026-12-17');
    expect(karachiDateOnly(new Date('2026-12-17T19:00:00.000Z'))).toBe('2026-12-18');
    expect(karachiDateOnly(new Date('2026-12-18T18:59:59.000Z'))).toBe('2026-12-18');
    expect(sourceContract).toContain('ten requests per Asia/Karachi calendar day per source');
    expect(sourceContract).not.toContain('ten requests per UTC day per source');
  });
});
