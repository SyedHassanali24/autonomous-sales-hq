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

it('keeps unknown CRM websites neutral in both the business list and profile heading', () => {
  expect(app).toContain("b.domain||'Website not recorded'");
  expect(app).toContain("businessDetail.business.domain||'Website not recorded'");
  expect(app).not.toContain("businessDetail.business.domain||'No website'");
});

describe('Services catalog first-use guidance', () => {
  it('shows a clear empty state before the first service is created', () => {
    expect(app).toContain('services.length===0');
    expect(app).toContain('No services yet');
    expect(app).toContain('Owner/Admin can add a service here.');
  });

  it('keeps service activation restricted to the Owner in the catalog UI', () => {
    expect(app).toContain("member?.role==='owner'&&<select aria-label=\"Service status\"");
    expect(app).toContain('Packages remain drafts until an owner approves them for quoting.');
  });

  it('describes the actual package creation form without implying exclusions are captured there', () => {
    expect(app).toContain('Create a draft package with its included scope and delivery window.');
    expect(app).toContain('Exclusions and assumptions are reviewed during proposal preparation.');
  });
});

describe('CRM Add Business form follows API field limits', () => {
  it('bounds all four visible fields to Worker validation limits', () => {
    expect(app).toContain('Business name<input required minLength={2} maxLength={120}');
    expect(app).toContain('Website (optional)<input maxLength={500}');
    expect(app).toContain('Industry<input required minLength={2} maxLength={80}');
    expect(app).toContain('City<input maxLength={100}');
  });

  it('trims values, converts blank optional fields to null and validates before submit', () => {
    expect(app).toContain('const name=businessForm.name.trim()');
    expect(app).toContain('const industry=businessForm.industry.trim()');
    expect(app).toContain('const city=businessForm.city.trim()||null');
    expect(app).toContain('const websiteUrl=businessForm.website_url.trim()||null');
    expect(app).toContain('Business name must be 2–120 characters.');
    expect(app).toContain('Industry must be 2–80 characters.');
    expect(app).toContain('City must be 2–100 characters or left blank.');
    expect(app).toContain('Website address must be 500 characters or fewer.');
  });
});
describe('CRM empty and no-match states', () => {
  it('distinguishes an empty workspace and provides a direct first-business action', () => {
    expect(app).toContain("{businesses.length===0?'No businesses added yet':'No matching businesses'}");
    expect(app).toContain("Add your first prospect manually${canManage?' or import a CSV':''}. Agents remain paused.");
    expect(app).toContain("businesses.length===0&&myRole!=='viewer'&&<button className=\"primary-button\" onClick={()=>setShowBusiness(true)}");
    expect(app).toContain('Add first business');
  });

  it('does not tell read-only Viewers to add a business they cannot create', () => {
    expect(app).toContain("myRole==='viewer'?'No business records are available yet. Ask an Owner/Admin to add the first prospect.'");
    expect(app).toContain("businesses.length===0&&myRole!=='viewer'&&<button className=\"primary-button\"");
  });

  it('provides a one-tap search reset when records exist but the filter has no matches', () => {
    expect(app).toContain('No business records match your current search. Try another name, industry or city.');
    expect(app).toContain("businesses.length>0&&<button className=\"text-button\" onClick={()=>setSearch('')}>Clear search</button>");
  });
});
