import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const start = worker.indexOf("api.patch('/crm/businesses/:id'");
const end = worker.indexOf("api.post('/crm/businesses/:id/contacts'", start);
const updateRoute = worker.slice(start, end);

describe('business profile update audit atomicity', () => {
  it('commits the profile update and audit record in one D1 batch', () => {
    expect(updateRoute).toContain('validateManualPipelineTransition');
    expect(updateRoute).toContain('CUSTOMER_ACCEPTANCE_REQUIRED');
    expect(updateRoute).toContain('PIPELINE_STAGE_LOCKED');
    expect(updateRoute).toContain('const updateStatements = [');
    expect(updateRoute).toContain("UPDATE businesses SET ' + updates.join(',') + ' WHERE id=?' + stageCompareAndSet");
    expect(updateRoute).toContain('const expectedCurrentStage = String(current.pipeline_stage ?? \'\')');
    expect(updateRoute).toContain('...values,expectedCurrentStage');
    expect(updateRoute).toContain('PIPELINE_STAGE_CONFLICT');
    expect(updateRoute).toContain('const updateWrites = await c.env.DB.batch(updateStatements)');
    expect(updateRoute).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
  });

  it('prevents a business profile update from creating a duplicate identity', () => {
    expect(updateRoute).toContain('const duplicateGuard = " AND NOT EXISTS (SELECT 1 FROM businesses AS other');
    expect(updateRoute).toContain('updateBindings.push(nextDomain,nextDomain,nextNormalizedName,nextCity,nextCountry)');
    expect(updateRoute).toContain("SELECT id FROM businesses WHERE id != ?");
    expect(updateRoute).toContain("error:'POSSIBLE_DUPLICATE'");
  });

  it('records a stage-change event only after a successful business update', () => {
    expect(updateRoute).toContain("'stage_changed',? WHERE changes() > 0");
    expect(updateRoute).toContain('from:current.pipeline_stage,to:nextStage');
    expect(updateRoute).toContain('updateWrites[0]?.meta?.changes ?? 0');
    expect(updateRoute).toContain("error:'BUSINESS_NOT_FOUND'");
  });
});


describe('business creation dedupe and audit atomicity', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const start = worker.indexOf("api.post('/crm/businesses'");
  const end = worker.indexOf("api.get('/crm/messages/:messageId/echo-draft'", start);
  const createRoute = worker.slice(start, end);

  it('rechecks domain and normalized-name identity inside the insert statement', () => {
    expect(createRoute).toContain('businessWrites = await c.env.DB.batch([');
    expect(createRoute).toContain('INSERT INTO businesses(id,name,normalized_name,domain,website_url,industry,city,country_code,pipeline_stage,priority) SELECT');
    expect(createRoute).toContain('WHERE NOT EXISTS (SELECT 1 FROM businesses');
    expect(createRoute).toContain("normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?");
  });

  it('writes creation event and audit only after the business insert succeeds', () => {
    expect(createRoute).toContain("'created',? WHERE changes() > 0");
    expect(createRoute).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(createRoute).toContain('businessWrites[0]?.meta?.changes ?? 0');
    expect(createRoute).toContain("error:'POSSIBLE_DUPLICATE'");
  });
});
