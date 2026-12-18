import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

describe('manual business duplicate fallback SQL', () => {
  it('closes the normalized-name predicate before LIMIT', () => {
    const expectedSql =
      "SELECT id FROM businesses WHERE (domain=? AND ? IS NOT NULL) OR (normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?) LIMIT 1";

    expect(worker).toContain(`"${expectedSql}"`);
  });
});
