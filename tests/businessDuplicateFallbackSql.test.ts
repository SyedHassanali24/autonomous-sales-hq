import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

describe('manual business duplicate fallback SQL', () => {
  it('closes the normalized-name predicate before LIMIT', () => {
    const match = worker.match(
      /const existing = await c\.env\.DB\.prepare\(\s*"([^"]+)"\s*\)/,
    );

    expect(match?.[1]).toBe(
      "SELECT id FROM businesses WHERE (domain=? AND ? IS NOT NULL) OR (normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?) LIMIT 1",
    );
  });

  it('keeps domain and normalized-name duplicate checks in the same lookup', () => {
    const match = worker.match(
      /const existing = await c\.env\.DB\.prepare\(\s*"([^"]+)"\s*\)/,
    );
    expect(match?.[1]).toContain('(domain=? AND ? IS NOT NULL)');
    expect(match?.[1]).toContain("(normalized_name=? AND COALESCE(city,'')=COALESCE(?,'') AND country_code=?)");
    expect(match?.[1]).toMatch(/\) LIMIT 1$/);
  });
});
