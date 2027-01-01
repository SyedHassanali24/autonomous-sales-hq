import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canAutomateSource, normalizeCredentialFreeHttpsUrl, validateSourceApproval } from '../src/shared/sources';

describe('approved source automation gate', () => {
  it('allows only an approved documented API with HTTPS terms', () => {
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'approved',automationAllowed:true,
      termsUrl:'https://example.org/terms',
    })).toBe(true);
  });

  it('rejects HTTPS URLs that embed username or password credentials', () => {
    const credentialUrl='https://api-user:secret@example.org/terms';
    expect(normalizeCredentialFreeHttpsUrl(credentialUrl)).toBeNull();
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'approved',automationAllowed:true,
      termsUrl:credentialUrl,
    })).toBe(false);
  });

  it('blocks manual research and unreviewed sources', () => {
    expect(canAutomateSource({
      accessMethod:'manual_research',status:'approved',automationAllowed:true,
      termsUrl:'https://example.org/terms',
    })).toBe(false);
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'under_review',automationAllowed:true,
      termsUrl:'https://example.org/terms',
    })).toBe(false);
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'approved',automationAllowed:true,
      termsUrl:'http://example.org/terms',
    })).toBe(false);
  });
});

describe('source registry owner review gate', () => {
  const base = {
    status:'approved' as const,
    accessMethod:'manual_research' as const,
    automationAllowed:false,
    baseUrl:'https://directory.example.org',
    termsUrl:null,
  };

  it('rejects generic or missing approval notes', () => {
    expect(validateSourceApproval({...base,reviewNotes:'Reviewed by owner.'})).toEqual({
      ok:false,error:'SOURCE_APPROVAL_REQUIRES_EVIDENCE_NOTE',
    });
    expect(validateSourceApproval({...base,reviewNotes:null})).toEqual({
      ok:false,error:'SOURCE_REVIEW_NOTE_REQUIRED',
    });
  });

  it('rejects a credential-bearing legacy terms URL even for manual-only approval', () => {
    expect(validateSourceApproval({
      ...base,
      reviewNotes:'The legacy source terms link contains embedded credentials and must be corrected before approval.',
      termsUrl:'https://terms-user:secret@example.org/terms',
    })).toEqual({ok:false,error:'TERMS_URL_MUST_BE_CREDENTIAL_FREE_HTTPS'});
  });

  it('rejects an embedded credential in a legacy base URL even for manual-only approval', () => {
    expect(validateSourceApproval({
      ...base,
      reviewNotes:'The source base URL contains an embedded user credential and must be replaced before approval.',
      baseUrl:'https://source-user:secret@example.org',
    })).toEqual({ok:false,error:'SOURCE_BASE_URL_MUST_BE_CREDENTIAL_FREE_HTTPS'});
  });

  it('accepts a substantive manual-use review note without enabling automation', () => {
    expect(validateSourceApproval({
      ...base,
      reviewNotes:'Checked the publisher terms and confirmed manual reference use only; no automated extraction or marketing permission.',
    })).toMatchObject({ok:true});
  });

  it('requires a documented API and HTTPS terms before automation', () => {
    expect(validateSourceApproval({
      status:'approved',reviewNotes:'Reviewed API documentation and terms; permitted endpoints and usage limits are recorded.',
      accessMethod:'manual_research',automationAllowed:true,baseUrl:'https://example.org',termsUrl:'https://example.org/terms',
    })).toEqual({ok:false,error:'AUTOMATION_REQUIRES_APPROVED_DOCUMENTED_API_AND_HTTPS_TERMS'});
  });

  it('requires a review note when a source is blocked or returned to review', () => {
    expect(validateSourceApproval({
      ...base,status:'blocked',reviewNotes:'Terms prohibit commercial reuse.',
    })).toMatchObject({ok:true});
    expect(validateSourceApproval({
      ...base,status:'under_review',reviewNotes:'Need to verify source terms.',
    })).toMatchObject({ok:true});
  });
});


describe('business source evidence audit atomicity', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const createStart = worker.indexOf("api.post('/crm/businesses/:id/sources'");
  const reviewStart = worker.indexOf("api.patch('/crm/businesses/:id/sources/:sourceId/review'", createStart);
  const scoreStart = worker.indexOf("api.post('/crm/businesses/:id/score'", reviewStart);
  const createRoute = worker.slice(createStart, reviewStart);
  const reviewRoute = worker.slice(reviewStart, scoreStart);

  it('rejects URLs containing embedded credentials before storing business source evidence', () => {
    expect(createRoute).toContain('sourceUrl.username || sourceUrl.password');
    expect(createRoute).toContain("['https:','http:'].includes(sourceUrl.protocol)");
  });

  it('rejects a credential-bearing stored registry base URL before domain matching', () => {
    expect(createRoute).toContain('normalizeCredentialFreeHttpsUrl(registry.base_url)');
    expect(createRoute).toContain("error: 'INVALID_REGISTRY_BASE_URL'");
  });

  it('creates source evidence, lead event and audit row in one conditional batch', () => {
    expect(createRoute).toContain('const sourceWrites = await c.env.DB.batch([');
    expect(createRoute).toContain("INSERT INTO sources(id,business_id,source_url,source_name,collection_method,evidence_summary,status,registry_id) SELECT ?,id,?,?,?,?,'unverified',? FROM businesses WHERE id=?");
    expect(createRoute).toContain("'source_added',? WHERE changes() > 0");
    expect(createRoute).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(createRoute).toContain('sourceWrites[0]?.meta?.changes ?? 0');
  });

  it('commits owner source review and both audit records atomically', () => {
    expect(reviewRoute).toContain('const reviewWrites = await c.env.DB.batch([');
    expect(reviewRoute).toContain('UPDATE sources SET status=?,evidence_summary=? WHERE id=? AND business_id=? AND status=?');
    expect(reviewRoute).toContain("'source_reviewed',? WHERE changes() > 0");
    expect(reviewRoute).toContain('reviewWrites[0]?.meta?.changes ?? 0');
    expect(reviewRoute).toContain("error:'SOURCE_REVIEW_CONFLICT'");
  });
});


describe('legacy source registry URL response redaction', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');
  const start = worker.indexOf("api.get('/compliance/sources'");
  const end = worker.indexOf("api.post('/compliance/sources'", start);
  const route = worker.slice(start, end);

  it('normalizes stored base and terms URLs before returning them and disables display of invalid automation', () => {
    expect(route).toContain('normalizeCredentialFreeHttpsUrl(source.base_url)');
    expect(route).toContain('normalizeCredentialFreeHttpsUrl(storedTermsUrl)');
    expect(route).toContain('url_validation_error: urlValidationError');
    expect(route).toContain('automation_allowed: urlValidationError ? 0 : source.automation_allowed');
  });

  it('hides invalid links in the registry UI and explains that the source must be replaced', () => {
    expect(app).toContain('source.url_validation_error');
    expect(app).toContain("disabled={loading||source.url_validation_error}");
    expect(app).toContain('Block this legacy entry and register a clean replacement.');
    expect(app).toContain('This legacy source has an unsafe URL and cannot be approved. Block it, then register a replacement with clean HTTPS URLs.');
  });
});

describe('source registry audit atomicity', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const createStart = worker.indexOf("api.post('/compliance/sources'");
  const reviewStart = worker.indexOf("api.patch('/compliance/sources/:id'", createStart);
  const nextRoute = worker.indexOf("api.get('/proposals'", reviewStart);
  const createRoute = worker.slice(createStart, reviewStart);
  const reviewRoute = worker.slice(reviewStart, nextRoute);

  it('rejects credentials in source base and terms URLs before storing registry data', () => {
    expect(createRoute).toContain('normalizeCredentialFreeHttpsUrl(body.base_url)');
    expect(createRoute).toContain('normalizeCredentialFreeHttpsUrl(body.terms_url)');
  });

  it('creates the registry source and its audit record in one batch', () => {
    expect(createRoute).toContain('registryWrites = await c.env.DB.batch([');
    expect(createRoute).toContain('INSERT INTO source_registry');
    expect(createRoute).toContain("INSERT INTO audit_log (id,actor_member_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(createRoute).toContain("error:'SOURCE_CREATE_ATOMIC_WRITE_FAILED'");
  });

  it('applies owner source review only against the version that was read and writes audit atomically', () => {
    expect(reviewRoute).toContain('const reviewWrites = await c.env.DB.batch([');
    expect(reviewRoute).toContain('WHERE id=? AND updated_at IS ?');
    expect(reviewRoute).toContain("action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes() > 0");
    expect(reviewRoute).toContain("error:'SOURCE_REVIEW_CONFLICT'");
  });
});


describe('SCOUT quota policy for canonical and legacy source URLs', () => {
  const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

  it('uses shared endpoint normalization for source creation and legacy quota edits', () => {
    const createStart = worker.indexOf("api.post('/compliance/sources'");
    const reviewStart = worker.indexOf("api.patch('/compliance/sources/:id'", createStart);
    const createRoute = worker.slice(createStart, reviewStart);
    const reviewEnd = worker.indexOf("api.patch('/compliance/sources/:id/scout-adapter'", reviewStart);
    const reviewRoute = worker.slice(reviewStart, reviewEnd);

    expect(createRoute).toContain('isScoutOverpassRegistryUrl(baseUrl.toString())');
    expect(reviewRoute).toContain('isScoutOverpassRegistryUrl(baseUrl)');
  });

  it('uses shared endpoint normalization for UI quota caps while retaining exact adapter enablement', () => {
    const saveStart = app.indexOf('async function saveRegistryQuotas(');
    const saveEnd = app.indexOf('async function toggleScoutAdapter(', saveStart);
    const saveRoute = app.slice(saveStart, saveEnd);

    expect(saveRoute).toContain('isScoutOverpassRegistryUrl(source.base_url)');
    expect(app).toContain("isScoutOverpassRegistryUrl(source.base_url)?1:60");
    expect(app).toContain("isScoutOverpassRegistryUrl(source.base_url)?10:1000");
    expect(app).toContain("source.base_url==='https://overpass.private.coffee/api/interpreter'&&source.terms_url==='https://overpass.private.coffee/'");
  });
});
