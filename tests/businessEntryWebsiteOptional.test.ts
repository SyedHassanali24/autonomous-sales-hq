import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

describe('business website entry remains optional and evidence-safe', () => {
  it('stores an unknown or blank website as null instead of inventing a domain', () => {
    expect(worker).toContain("if (value === undefined || value === null || value === '') return { url: null, domain: null }");
    expect(worker).toContain('const website = parseWebsite(body.website_url)');
    expect(worker).toContain('if (parsed.username || parsed.password) return null;');
  });

  it('keeps the Add Business website input optional and blank by default', () => {
    expect(app).toContain("useState({name:'',website_url:'',industry:'Restaurant',city:'Karachi'})");
    expect(app).toContain('Website (optional)');
    expect(app).toContain('Leave blank if the website is unknown or not verified.');
    expect(app).toContain('a blank field does not prove the business has no website.');
  });
});


it('does not describe a blank CRM website field as proof that a business has no website', () => {
  expect(app).toContain("b.domain||'Website not recorded'");
  expect(app).not.toContain("b.domain||'No website added'");
});
