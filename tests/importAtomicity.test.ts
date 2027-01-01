import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const start = worker.indexOf("api.post('/crm/import/manual'");
const end = worker.indexOf("api.get('/crm/businesses'", start);
const importRoute = worker.slice(start, end);

describe('manual CSV import concurrency and audit integrity', () => {
  it('rechecks domain and normalized identity inside every business insert', () => {
    expect(importRoute).toContain('INSERT INTO businesses(id,name,normalized_name,domain,website_url,industry,city,country_code,pipeline_stage,priority,import_batch_id) SELECT');
    expect(importRoute).toContain('WHERE NOT EXISTS (SELECT 1 FROM businesses');
    expect(importRoute).toContain("normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?");
  });

  it('gates lead events, contacts and sources on a successful business insert', () => {
    expect(importRoute).toContain("'imported',? WHERE changes() > 0");
    expect(importRoute).toContain('public_source_url) SELECT ?,?,?,?,? WHERE changes() > 0');
    expect(importRoute).toContain("'unverified' WHERE changes() > 0");
  });

  it('recalculates actual created/duplicate counts after transactional insert attempts', () => {
    expect(importRoute).toContain('created_rows=(SELECT COUNT(*) FROM businesses WHERE import_batch_id=?)');
    expect(importRoute).toContain('duplicate_rows=?-invalid_rows-');
    expect(importRoute).toContain('const savedBatch = await c.env.DB.prepare(');
    expect(importRoute).toContain('created_count:savedBatch.created_rows');
    expect(importRoute).toContain('duplicate_count:savedBatch.duplicate_rows');
  });

  it('commits import batch counts and an audit row in the same D1 batch', () => {
    expect(importRoute).toContain('const statements: D1PreparedStatement[] = [');
    expect(importRoute).toContain('statements.push(c.env.DB.prepare(\n    "INSERT INTO audit_log');
    expect(importRoute).toContain("json_object('total_rows',total_rows,'created_rows',created_rows,'duplicate_rows',duplicate_rows,'invalid_rows',invalid_rows)");
    expect(importRoute).toContain('await c.env.DB.batch(statements)');
  });

  it('keeps imported contact permission unknown and source evidence unverified', () => {
    expect(importRoute).toContain("contact_permission:'unknown'");
    expect(importRoute).toContain("source_status:'unverified'");
    expect(importRoute).toContain("note:'Manual import only. No message was sent; contact permissions remain unknown.'");
  });
});
