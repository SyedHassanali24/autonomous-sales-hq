import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const start = worker.indexOf("api.patch('/crm/businesses/:id'");
const end = worker.indexOf("api.post('/crm/businesses/:id/contacts'", start);
const updateRoute = worker.slice(start, end);

describe('business profile update audit atomicity', () => {
  it('commits the profile update and audit record in one D1 batch', () => {
    expect(updateRoute).toContain('const updateStatements = [');
    expect(updateRoute).toContain("UPDATE businesses SET ' + updates.join(',') + ' WHERE id=?");
    expect(updateRoute).toContain('const updateWrites = await c.env.DB.batch(updateStatements)');
    expect(updateRoute).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
  });

  it('records a stage-change event only after a successful business update', () => {
    expect(updateRoute).toContain("'stage_changed',? WHERE changes() > 0");
    expect(updateRoute).toContain('from:current.pipeline_stage,to:nextStage');
    expect(updateRoute).toContain('updateWrites[0]?.meta?.changes ?? 0');
    expect(updateRoute).toContain("error:'BUSINESS_NOT_FOUND'");
  });
});
