import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const productionWorkflow = readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8');
const previewWorkflow = readFileSync(new URL('../.github/workflows/preview-harbour-table.yml', import.meta.url), 'utf8');

describe('deployment workflow safety gates', () => {
  it('keeps Production deployment manual-only with no push trigger', () => {
    expect(productionWorkflow).toContain('workflow_dispatch:');
    expect(productionWorkflow).not.toMatch(/^\\s*push:/m);
    expect(productionWorkflow).not.toMatch(/^\\s*pull_request:/m);
  });

  it('requires the owner identity and both explicit Production attestations', () => {
    expect(productionWorkflow).toContain("github.ref == 'refs/heads/main'");
    expect(productionWorkflow).toContain("github.actor == 'SyedHassanali24'");
    expect(productionWorkflow).toContain("github.triggering_actor == 'SyedHassanali24'");
    expect(productionWorkflow).toContain('inputs.owner_approved == true');
    expect(productionWorkflow).toContain('inputs.production_schema_verified == true');
    expect(productionWorkflow).toContain('required: true');
    expect(productionWorkflow).toContain('release_reference:');
  });

  it('keeps the integrated Preview workflow manual-only and owner-gated', () => {
    expect(previewWorkflow).toContain('workflow_dispatch:');
    expect(previewWorkflow).not.toMatch(/^\\s*push:/m);
    expect(previewWorkflow).toContain("github.ref == 'refs/heads/main'");
    expect(previewWorkflow).toContain("github.actor == 'SyedHassanali24'");
    expect(previewWorkflow).toContain("github.triggering_actor == 'SyedHassanali24'");
    expect(previewWorkflow).toContain('inputs.preview_ledger_reconciled == true');
    expect(previewWorkflow).toContain('inputs.preview_migration_0010_applied == true');
    expect(previewWorkflow).toContain('inputs.preview_deploy_approved == true');
  });

  it('pins Preview deployment to the exact open PR #30 candidate commit', () => {
    expect(previewWorkflow).toContain('SOURCE_COMMIT');
    expect(previewWorkflow).toContain('^[[0-9a-f]]{40}$'.replaceAll('[','['));
    expect(previewWorkflow).toContain('.head.sha == $commit');
    expect(previewWorkflow).toContain('.head.ref == "integration/sales-hq-owner-review-candidate"');
    expect(previewWorkflow).toContain('.merged == false');
    expect(previewWorkflow).toContain('ref: ${{ inputs.source_commit }}');
  });

  it('checks the dedicated Preview D1, Access audience, environment and disabled Cron', () => {
    expect(previewWorkflow).toContain('5498bec6-1d49-4ce7-89c5-f61761670ad2');
    expect(previewWorkflow).toContain('3a560b8dba044bb6bb4c697c6ef63c7d1d79df535c48dedce28f86814050407b');
    expect(previewWorkflow).toContain('APP_ENV.text == "preview"');
    expect(previewWorkflow).toContain('environment=preview');
    expect(previewWorkflow).toContain('triggers: isPreview ? [] : [triggers.scheduled');
  });

  it('uses only the named isolated Preview deployment command and never applies migrations', () => {
    expect(previewWorkflow).toContain('npx cf previews deploy --preview-name harbour-table-demo');
    expect(previewWorkflow).not.toMatch(/wrangler\\s+d1\\s+migrations\\s+apply|migrations\\/.*\\.sql/i);
  });
});
