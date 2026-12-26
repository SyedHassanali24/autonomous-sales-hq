import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const start = worker.indexOf("api.get('/crm/businesses'");
const end = worker.indexOf("\napi.", start);
const route = worker.slice(start, end);

describe('CRM business list pagination', () => {
  it('uses finite integer limits and safe non-negative offsets', () => {
    expect(route).toContain("const rawLimit = Number(c.req.query('limit') || 50)");
    expect(route).toContain('Number.isInteger(rawLimit)');
    expect(route).toContain("const rawOffset = Number(c.req.query('offset') || 0)");
    expect(route).toContain('Number.isSafeInteger(rawOffset) && rawOffset >= 0');
    expect(route).toContain('Math.min(1_000_000, rawOffset)');
  });
});
