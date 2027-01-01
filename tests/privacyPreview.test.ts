import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const worker=readFileSync(new URL('../src/worker/index.ts',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/client/App.tsx',import.meta.url),'utf8');
const start=worker.indexOf("api.post('/compliance/privacy/deletion-preview'");
const end=worker.indexOf("api.get('/compliance/sources'",start);
const route=worker.slice(start,end);
describe('read-only customer data deletion preview',()=>{
  it('is Owner-only and validates a specific CRM business record',()=>{
    expect(route).toContain("actor.role!=='owner'");
    expect(route).toContain('BUSINESS_ID_REQUIRED');
    expect(route).toContain('BUSINESS_NOT_FOUND');
  });
  it('returns only linked-record counts and never reads message bodies or contact details',()=>{
    for(const table of ['contacts','contact_permissions','sources','lead_scores','lead_events','conversations','messages','discovery_records','proposals','deals','campaign_leads','lead_import_batches','tasks','agent_runs','approvals','audit_log']) {
      expect(route).toContain('COUNT(*)'); expect(route).toContain(table);
    }
    expect(route).not.toContain('SELECT m.body');
    expect(route).not.toContain('business_email'); expect(route).not.toContain('business_phone');
  });
  it('is dry-run only and keeps financial records flagged for separate review',()=>{
    expect(route).toContain('deletion_supported:false');
    expect(route).toContain('manual_review_required:true');
    expect(route).toContain('protected_financial_records');
    expect(route).toContain('Proposal and deal records reference this business');
    expect(route).toContain('No automatic retention or deletion policy is configured');
    expect(route).toContain('COUNT(DISTINCT lib.id)');
    expect(route).toContain('FROM lead_import_batches lib JOIN businesses b ON b.import_batch_id=lib.id');
    expect(route).toContain('suppression list is workspace-wide and fingerprint-based');
    expect(route).toContain("input_json LIKE '%' || ? || '%'");
    expect(route).toContain('possible_agent_tasks');
    expect(route).toContain('possible_agent_runs');
    expect(route).toContain('possible_approvals');
    expect(route).toContain('business_audit_events');
    expect(route).toContain('substring matching can produce false positives');
    expect(route).not.toContain('DELETE FROM'); expect(route).not.toContain('UPDATE '); expect(route).not.toContain('INSERT INTO');
  });
  it('checks Owner authorization and business existence before running count queries',()=>{
    const ownerCheck=route.indexOf("actor.role!=='owner'");
    const bodyRead=route.indexOf('readJsonObject');
    const businessLookup=route.indexOf('SELECT id,name FROM businesses WHERE id=?');
    const countsStart=route.indexOf('Promise.all');
    expect(ownerCheck).toBeGreaterThanOrEqual(0);
    expect(ownerCheck).toBeLessThan(bodyRead);
    expect(bodyRead).toBeLessThan(businessLookup);
    expect(businessLookup).toBeLessThan(countsStart);
    expect(route).toContain("if(!business) return c.json({error:'BUSINESS_NOT_FOUND'},404)");
  });
  it('uses parameter binding for every business-specific count and never interpolates identifiers into SQL',()=>{
    const countQueries=route.split('db.prepare(').slice(1);
    expect(countQueries).toHaveLength(16);
    for(const query of countQueries) {
      expect(query).toContain('.bind(');
      expect(query).toContain('.first<');
      expect(query).not.toMatch(/\$\{businessId\}/);
    }
    expect(route).toContain("entity_type='business' AND entity_id=?");
    expect(route).toContain('WHERE b.id=?');
  });
  it('clears stale preview data before a new request and after a failed request',()=>{
    const handler=app.slice(app.indexOf('async function previewBusinessDeletion'),app.indexOf('async function updateAgent',app.indexOf('async function previewBusinessDeletion')));
    expect(handler).toContain("setPrivacyPreview(null)");
    expect(handler).toContain("catch(e) { setPrivacyPreview(null);");
    expect(app).toContain('<select required disabled={loading} value={privacyBusinessId}');
  });
  it('exposes a clear Owner-only preview UI and states that no data was deleted',()=>{
    expect(app).toContain('/compliance/privacy/deletion-preview');
    expect(app).toContain('Retention & deletion review');
    expect(app).toContain('No data deleted.');
    expect(app).toContain('MANUAL REVIEW');
  });
});
