import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

describe('business duplicate fallback and request body guards', () => {
  it('closes the normalized-name predicate before LIMIT', () => {
    const expectedSql =
      "SELECT id FROM businesses WHERE (domain=? AND ? IS NOT NULL) OR (normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?) LIMIT 1";

    expect(worker).toContain(`"${expectedSql}"`);
  });

  it('enforces the request byte limit while streaming instead of buffering an unbounded body', () => {
    const start = worker.indexOf('async function readJsonObject');
    const end = worker.indexOf('async function audit', start);
    const bodyReader = worker.slice(start, end);

    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(bodyReader).toContain('request.body?.getReader()');
    expect(bodyReader).toContain('totalBytes > 65_536');
    expect(bodyReader).not.toContain('request.text()');
  });
});
