import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

function routeBlock(start: string, end: string): string {
  const startAt = worker.indexOf(start);
  const endAt = worker.indexOf(end, startAt + start.length);
  if (startAt < 0 || endAt < 0) throw new Error(`Could not locate route block: ${start}`);
  return worker.slice(startAt, endAt);
}

describe('service and package audit atomicity', () => {
  const serviceCreate = routeBlock("api.post('/services'", "api.patch('/services/:id'");
  const serviceUpdate = routeBlock("api.patch('/services/:id'", "api.get('/crm/imports'");
  const packageCreate = routeBlock("api.post('/services/:id/packages'", "api.patch('/service-packages/:id'");
  const packageUpdate = routeBlock("api.patch('/service-packages/:id'", "api.get('/analytics/overview'");

  it('creates a draft service and audit record in one D1 batch', () => {
    expect(serviceCreate).toContain('serviceWrites = await c.env.DB.batch([');
    expect(serviceCreate).toContain('INSERT INTO services(id,name,slug,category,description,currency,price_min,price_max)');
    expect(serviceCreate).toContain('WHERE changes() > 0');
    expect(serviceCreate).toContain('SERVICE_CREATE_ATOMIC_WRITE_FAILED');
  });

  it('updates service fields and audit record atomically', () => {
    expect(serviceUpdate).toContain('const updateWrites = await c.env.DB.batch([');
    expect(serviceUpdate).toContain('UPDATE services SET ');
    expect(serviceUpdate).toContain('WHERE changes() > 0');
    expect(serviceUpdate).toContain('updateWrites[0]?.meta?.changes ?? 0');
    expect(serviceUpdate).toContain("existing.status === 'active' && actor.role !== 'owner'");
    expect(serviceUpdate).toContain("if (actor.role !== 'owner') whereSql += \" AND status!='active'\"");
    expect(serviceUpdate).toContain('ACTIVE_SERVICE_OWNER_ONLY');
  });

  it('creates a package only while its parent service exists and audits in the same batch', () => {
    expect(packageCreate).toContain('const packageWrites = await c.env.DB.batch([');
    expect(packageCreate).toContain("SELECT ?,id,?,?, ?,?,?,'draft',?,? FROM services WHERE id=?");
    expect(packageCreate).toContain("action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(packageCreate).toContain('packageWrites[0]?.meta?.changes ?? 0');
  });

  it('rechecks active parent service when publishing a package and commits its audit atomically', () => {
    expect(packageUpdate).toContain('const updateWrites = await c.env.DB.batch([');
    expect(packageUpdate).toContain("AND EXISTS (SELECT 1 FROM services WHERE id=? AND status='active')");
    expect(packageUpdate).toContain('WHERE changes() > 0');
    expect(packageUpdate).toContain('updateWrites[0]?.meta?.changes ?? 0');
    expect(packageUpdate).toContain('SERVICE_MUST_BE_ACTIVE_FIRST');
    expect(packageUpdate).toContain("existing.status==='active' && actor.role!=='owner'");
    expect(packageUpdate).toContain("if (actor.role !== 'owner') whereSql += \" AND status!='active'\"");
    expect(packageUpdate).toContain('ACTIVE_PACKAGE_OWNER_ONLY');
  });

  it('keeps service and package creation in draft state by default', () => {
    expect(serviceCreate).toContain("return c.json({ id, status: 'draft' }, 201)");
    expect(packageCreate).toContain("'draft'");
    expect(packageCreate).toContain("return c.json({id,status:'draft'},201)");
  });
});
