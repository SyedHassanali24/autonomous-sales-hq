import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const productionWorkflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const previewWorkflow = readFileSync(new URL('../.github/workflows/preview-harbour-table.yml', import.meta.url), 'utf8');
const workerSource = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');
const previewOwnerQa = readFileSync(new URL('../docs/PREVIEW_OWNER_ACCESS_QA_CHECKLIST.md', import.meta.url), 'utf8');
const authAccessDoc = readFileSync(new URL('../docs/AUTHENTICATION_AND_TEAM_ACCESS.md', import.meta.url), 'utf8');
const previewProvisioning = readFileSync(new URL('../docs/ISOLATED_PREVIEW_PROVISIONING.md', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

describe('deployment workflow safety gates', () => {
  it('keeps Production deployment manual-only with no push or pull-request trigger', () => {
    expect(productionWorkflow).toContain('workflow_dispatch:');
    expect(productionWorkflow).not.toMatch(/^\s*push:/m);
    expect(productionWorkflow).not.toMatch(/^\s*pull_request:/m);
  });

  it('requires the approved merged release commit and rechecks approval plus current main immediately before upload', () => {
    expect(productionWorkflow).toContain('/git/ref/heads/main');
    expect(productionWorkflow).toContain(".object.sha == $commit");
    expect(productionWorkflow).toContain('Verified the approved release commit is the exact current main HEAD; stale releases are rejected.');
    const finalCheck = productionWorkflow.indexOf('Recheck independent approval and exact merged commit immediately before upload');
    const deploy = productionWorkflow.indexOf('      - name: Deploy Worker');
    expect(finalCheck).toBeGreaterThan(-1);
    expect(deploy).toBeGreaterThan(finalCheck);
    const finalGate = productionWorkflow.slice(finalCheck,deploy);
    expect(finalGate).toContain('/pulls/$RELEASE_PR_NUMBER/reviews?per_page=100&page=$page');
    expect(finalGate).toContain('node scripts/check-independent-pr-approval.mjs');
    expect(finalGate).toContain('.merge_commit_sha == $commit');
    expect(finalGate).toContain('.object.sha == $commit');
    expect(productionWorkflow).not.toContain('/compare/$SOURCE_COMMIT...main');
  });

  it('requires the owner identity and both explicit Production attestations', () => {
    expect(productionWorkflow).toContain("github.ref == 'refs/heads/main'");
    expect(productionWorkflow).toContain("github.actor == 'SyedHassanali24'");
    expect(productionWorkflow).toContain("github.triggering_actor == 'SyedHassanali24'");
    expect(productionWorkflow).toContain('inputs.owner_approved == true');
    expect(productionWorkflow).toContain('inputs.production_schema_verified == true');
    expect(productionWorkflow).toContain('inputs.production_migration_0010_applied == true');
    expect(productionWorkflow).toContain('inputs.production_migration_0011_applied == true');
    expect(productionWorkflow).toContain('release_reference:');
  });

  it('keeps the integrated Preview workflow manual-only and owner-gated', () => {
    expect(previewWorkflow).toContain('workflow_dispatch:');
    expect(previewWorkflow).not.toMatch(/^\s*push:/m);
    expect(previewWorkflow).toContain("github.ref == 'refs/heads/integration/sales-hq-owner-review-candidate'");
    expect(previewWorkflow).toContain("github.actor == 'SyedHassanali24'");
    expect(previewWorkflow).toContain("github.triggering_actor == 'SyedHassanali24'");
    expect(previewWorkflow).toContain('inputs.preview_ledger_reconciled == true');
    expect(previewWorkflow).toContain('inputs.preview_migration_0010_applied == true');
    expect(previewWorkflow).toContain('inputs.preview_deploy_approved == true');
  });

  it('pins Preview deployment to the exact open PR #30 candidate commit', () => {
    expect(previewWorkflow).toContain('SOURCE_COMMIT');
    expect(previewWorkflow).toContain('^[0-9a-f]{40}$');
    expect(previewWorkflow).toContain('.head.sha == $commit');
    expect(previewWorkflow).toContain('.head.ref == "integration/sales-hq-owner-review-candidate"');
    expect(previewWorkflow).toContain('.merged == false');
    expect(previewWorkflow).toContain('ref: \${{ inputs.source_commit }}');
  });

  it('verifies isolated Preview rate-limit namespaces and budgets before accepting deployment', () => {
    expect(previewWorkflow).toContain("EDGE_RATE_LIMITER: bindings.rateLimit({");
    expect(previewWorkflow).toContain("MEMBER_RATE_LIMITER: bindings.rateLimit({");
    expect(previewWorkflow).toContain("namespace: isPreview ? '91812001' : '91812002'");
    expect(previewWorkflow).toContain("namespace: isPreview ? '91812003' : '91812004'");
    expect(previewWorkflow).toContain('.result.env.EDGE_RATE_LIMITER.namespace_id == "91812001"');
    expect(previewWorkflow).toContain('.result.env.EDGE_RATE_LIMITER.simple.limit == 120');
    expect(previewWorkflow).toContain('.result.env.MEMBER_RATE_LIMITER.namespace_id == "91812003"');
    expect(previewWorkflow).toContain('.result.env.MEMBER_RATE_LIMITER.simple.limit == 300');
    expect(previewWorkflow).toContain('"EDGE_RATE_LIMITER","MEMBER_RATE_LIMITER"');
  });

  it('probes health through the mounted /api route in both release workflows', () => {
    expect(workerSource).toContain("api.get('/health'");
    expect(workerSource).toContain("if (url.pathname.startsWith('/api/'))");
    expect(workerSource).toContain("const path = url.pathname.slice(4) || '/'");
    expect(productionWorkflow).toContain('"$PRODUCTION_URL/api/health"');
    expect(previewWorkflow).toContain('"$PREVIEW_URL/api/health"');
    expect(productionWorkflow).not.toContain('"$PRODUCTION_URL/health"');
    expect(previewWorkflow).not.toContain('"$PREVIEW_URL/health"');
  });

  it('documents the Worker Access identity paths and the native isolated Preview topology', () => {
    expect(workerSource).toContain('access.getIdentity()');
    expect(workerSource).toContain("request.headers.get('cf-access-jwt-assertion')");
    expect(workerSource).toContain('verifyCloudflareAccessJwt(token');
    expect(authAccessDoc).toContain('`ctx.access.getIdentity()`');
    expect(authAccessDoc).toContain('`cf-access-jwt-assertion`');
    expect(authAccessDoc).toContain('RS256');
    expect(authAccessDoc).toContain('configured issuer');
    expect(authAccessDoc).toContain('application audience');
    expect(authAccessDoc).toContain('harbour-table-demo');
    expect(authAccessDoc).toContain('not a second Worker script');
    expect(authAccessDoc).not.toContain('Create a separately named preview Worker');
  });

  it('keeps the current Preview release facts explicit without pinning a changing deployment number or CI snapshot', () => {
    expect(previewProvisioning).toContain('Current status — read-only re-verified 30 December 2026');
    expect(previewProvisioning).toContain('PR #30 is **Ready for Review, open, unmerged and mergeable**');
    expect(previewProvisioning).toContain('current candidate has **not** been deployed to Preview');
    expect(previewProvisioning).toContain('migrations 0001–0011');
    expect(previewProvisioning).toContain('all three SCOUT tables and required schema are present');
    expect(previewProvisioning).toContain('zero rows in all three SCOUT tables');
    expect(previewProvisioning).toContain('current runtime-code candidate is `a98d842cd8268781b0c4c66eb9d1c95c44a95f6b`');
    expect(previewProvisioning).toContain('`GET /api/health`');
    expect(previewProvisioning).not.toContain('health probe is `GET /health`');
    expect(previewProvisioning).toContain('preview_migration_0011_applied=true');
    expect(previewProvisioning).toContain('Production migrations 0010/0011 are absent');
  });

  it('keeps operator documentation on the mounted /api/health route', () => {
    expect(previewOwnerQa).toContain('`/api/health`');
    expect(previewOwnerQa).not.toContain('`/health`');
    expect(previewOwnerQa).toContain('Preview `/api/health`');
    expect(previewOwnerQa).not.toContain('Preview `/health`');
    expect(readme).toContain('mounted `/api/health` route');
    expect(readme).not.toContain('Production `/health`');
  });

  it('checks the dedicated Preview D1, Access audience, environment and disabled Cron', () => {
    expect(previewWorkflow).toContain('5498bec6-1d49-4ce7-89c5-f61761670ad2');
    expect(previewWorkflow).toContain('3a560b8dba044bb6bb4c697c6ef63c7d1d79df535c48dedce28f86814050407b');
    expect(previewWorkflow).toContain('APP_ENV.text == "preview"');
    expect(previewWorkflow).toContain('triggers: isPreview ? [] : [triggers.scheduled');
  });

  it('dry-runs Preview, rechecks exact PR #30 head, then uploads the isolated Preview', () => {
    const dryRun = previewWorkflow.indexOf('npx cf previews deploy --preview-name harbour-table-demo --dry-run');
    const finalCheck = previewWorkflow.indexOf('Recheck independent approval and exact PR #30 head immediately before Preview upload');
    const deploy = previewWorkflow.indexOf('npx cf previews deploy --preview-name harbour-table-demo >');
    expect(dryRun).toBeGreaterThan(-1);
    expect(finalCheck).toBeGreaterThan(dryRun);
    expect(deploy).toBeGreaterThan(finalCheck);
    const recheck = previewWorkflow.slice(finalCheck,deploy);
    expect(recheck).toContain('/pulls/30');
    expect(recheck).toContain('.head.sha == $commit');
    expect(previewWorkflow).not.toMatch(/wrangler\s+d1\s+migrations\s+apply|migrations\/.*\.sql/i);
  });
});


describe('Production database release preflight', () => {
  it('fails closed unless the exact 0010 migration and proposal column exist in Production D1', () => {
    expect(productionWorkflow).toContain('Read-only verify Production D1 migration ledger and required column');
    expect(productionWorkflow).toContain('dfbfb388-1e4a-454c-975f-9d66e3dc8428');
    expect(productionWorkflow).toContain('0010_proposal_tax_evidence');
    expect(productionWorkflow).toContain('6c66ece7007e3283ccb6b5cadc6769c74d69cc67');
    expect(productionWorkflow).toContain("WHERE name = 'tax_evidence_ref'");
    expect(productionWorkflow).toContain('.result[0].results[0].type == "TEXT"');
    expect(productionWorkflow).toContain('.result[0].results[0].not_null == 1');
    expect(productionWorkflow).toContain('.result[0].results[0].default_value == "\'\'"');
    expect(productionWorkflow).toContain('(.result[0].results | sort_by(.migration_id)) == $expected');
  });

  it('uses the Cloudflare D1 query endpoint as a zero-write SELECT and never applies migrations', () => {
    expect(productionWorkflow).toContain('/d1/database/$PRODUCTION_DATABASE_ID/query');
    expect(productionWorkflow).toContain('.result[0].meta.rows_written == 0');
    expect(productionWorkflow).not.toMatch(/wrangler\\s+d1\\s+migrations\\s+apply|cf\\s+d1\\s+migrations\\s+apply/i);
    expect(previewWorkflow).not.toMatch(/wrangler\\s+d1\\s+migrations\\s+apply|cf\\s+d1\\s+migrations\\s+apply/i);
  });
});

describe('Preview database release preflight', () => {
  it('requires the exact Preview D1 ledger, tax evidence and complete SCOUT schema using zero-write queries', () => {
    expect(previewWorkflow).toContain('5498bec6-1d49-4ce7-89c5-f61761670ad2');
    expect(previewWorkflow).toContain("SELECT migration_id, checksum FROM schema_migrations ORDER BY migration_id");
    expect(previewWorkflow).toContain('"migration_id":"0010_proposal_tax_evidence"');
    expect(previewWorkflow).toContain('"checksum":"6c66ece7007e3283ccb6b5cadc6769c74d69cc67"');
    expect(previewWorkflow).toContain('"migration_id":"0011_scout_overpass_adapter"');
    expect(previewWorkflow).toContain('"checksum":"aa4a0def8bf5429b94327e02a11f07ac54cb2b7e"');
    expect(previewWorkflow).toContain("name = 'tax_evidence_ref'");
    expect(previewWorkflow).toContain('source_columns_sql');
    expect(previewWorkflow).toContain('scout_tables_sql');
    expect(previewWorkflow).toContain('scout_columns_sql');
    expect(previewWorkflow).toContain('scout_indexes_sql');
    expect(previewWorkflow).toContain('exact SCOUT column definitions');
    expect(previewWorkflow).toContain('.result[0].meta.rows_written == 0');
    expect(previewWorkflow).toContain('Preview D1 ledger 0001–0011');
    expect(previewWorkflow).toContain('expected 0001–0011 read-only snapshot');
  });

  it('requires the Preview ledger and schema check before the isolated Worker deploy command', () => {
    const preflight = previewWorkflow.indexOf('Read-only verify Preview D1 migration ledger and required column');
    const deploy = previewWorkflow.indexOf('npx cf previews deploy --preview-name harbour-table-demo');
    expect(preflight).toBeGreaterThan(-1);
    expect(deploy).toBeGreaterThan(preflight);
    expect(previewWorkflow).not.toMatch(/wrangler\\s+d1\\s+migrations\\s+apply|cf\\s+d1\\s+migrations\\s+apply/i);
  });
});

describe('Cloudflare API token verification', () => {
  it('checks that the Preview token is active and reports expiry before the D1 preflight', () => {
    const tokenCheck = previewWorkflow.indexOf('Verify Cloudflare token status and expiry');
    const d1Check = previewWorkflow.indexOf('Read-only verify Preview D1 migration ledger and required column');
    expect(tokenCheck).toBeGreaterThan(-1);
    expect(d1Check).toBeGreaterThan(tokenCheck);
    expect(previewWorkflow).toContain('/user/tokens/verify');
    expect(previewWorkflow).toContain('.result.status // "unknown"');
    expect(previewWorkflow).toContain('.result.expires_on // "not set"');
    expect(previewWorkflow).toContain('Cloudflare API token is not active');
    expect(previewWorkflow).toContain('Token value was not printed.');
  });
});

describe('Preview D1 preflight diagnostics', () => {
  it('preserves Cloudflare HTTP error details and identifies the least-privilege D1 read permission', () => {
    expect(previewWorkflow).toContain('--write-out \'%{http_code}\'');
    expect(previewWorkflow).toContain('Cloudflare D1 read-only preflight failed (HTTP $status)');
    expect(previewWorkflow).toContain('the account-level D1 Read permission for Cloudflare account $ACCOUNT_ID');
    expect(previewWorkflow).toContain('D1 Read is not a per-database grant');
    expect(previewWorkflow).toContain('this SELECT-only preflight does not require D1 Write');
    expect(previewWorkflow).toContain('Response: $detail');
    expect(previewWorkflow).toContain('query_preview_d1 "$ledger_sql"');
    expect(previewWorkflow).toContain('query_preview_d1 "$column_sql"');
    expect(previewWorkflow).toContain('query_preview_d1 "$source_columns_sql"');
    expect(previewWorkflow).toContain('query_preview_d1 "$scout_tables_sql"');
    expect(previewWorkflow).toContain('query_preview_d1 "$scout_columns_sql"');
    expect(previewWorkflow).toContain('query_preview_d1 "$scout_indexes_sql"');
    const preflightStart = previewWorkflow.indexOf('Read-only verify Preview D1 migration ledger and required column');
    const preflightEnd = previewWorkflow.indexOf('Verify Preview-only build configuration', preflightStart);
    const preflight = previewWorkflow.slice(preflightStart, preflightEnd);
    expect(preflight).toContain('curl --silent --show-error --max-time 30');
    expect(preflight).not.toContain('curl --fail --silent --show-error');
  });
});
