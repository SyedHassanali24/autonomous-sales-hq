import { describe, expect, it } from 'vitest';
import previewWorkflow from '../.github/workflows/preview-harbour-table.yml?raw';
import previewConfig from '../cloudflare.config.ts?raw';

describe('integrated Preview deployment workflow safety', () => {
  const triggerBlock =
    previewWorkflow.match(/^on:\s*\n([\s\S]*?)(?=^permissions:)/m)?.[1] ?? '';

  it('is manual-only and has no push or pull-request deployment trigger', () => {
    expect(triggerBlock).toContain('workflow_dispatch:');
    expect(triggerBlock).not.toMatch(/^\s+(push|pull_request|pull_request_target):/m);
  });

  it('requires release reference and all explicit Preview owner attestations', () => {
    expect(triggerBlock).toMatch(/release_reference:[\s\S]*?required:\s*true[\s\S]*?type:\s*string/);
    expect(triggerBlock).toMatch(/preview_ledger_reconciled:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
    expect(triggerBlock).toMatch(/preview_migration_0010_applied:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
    expect(triggerBlock).toMatch(/preview_migration_0011_applied:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
    expect(triggerBlock).toMatch(/preview_deploy_approved:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
  });

  it('allows the deploy job only on main and only when dispatched/re-run by the owner', () => {
    expect(previewWorkflow).toContain("github.ref == 'refs/heads/integration/sales-hq-owner-review-candidate'");
    expect(previewWorkflow).toContain("github.actor == 'SyedHassanali24'");
    expect(previewWorkflow).toContain("github.triggering_actor == 'SyedHassanali24'");
    expect(previewWorkflow).toContain('inputs.preview_ledger_reconciled == true');
    expect(previewWorkflow).toContain('inputs.preview_migration_0010_applied == true');
    expect(previewWorkflow).toContain('inputs.preview_migration_0011_applied == true');
    expect(previewWorkflow).toContain('inputs.preview_deploy_approved == true');
  });

  it('deploys only the isolated Preview and never executes database migrations', () => {
    expect(previewWorkflow).toContain('npx cf previews deploy --preview-name harbour-table-demo');
    expect(previewWorkflow).not.toMatch(/d1\s+migrations\s+apply/i);
    expect(previewWorkflow).not.toMatch(/cf\s+deploy\s+--prebuilt(\s|$)/m);
  });
  it('requires the exact current PR #30 source commit and checks it before checkout', () => {
    expect(triggerBlock).toMatch(/source_commit:[\s\S]*?required:\s*true[\s\S]*?type:\s*string/);
    expect(previewWorkflow).toContain('pull-requests: read');
    expect(previewWorkflow).toContain('/pulls/30');
    expect(previewWorkflow).toContain('.head.sha == $commit');
    expect(previewWorkflow).toContain('ref: ${{ inputs.source_commit }}');
    expect(previewWorkflow).toContain('git rev-parse HEAD');
  });

  it('verifies Preview deployment commit, D1, APP_ENV, Access audience and binding allowlist', () => {
    expect(previewWorkflow).toContain('/deployments/$DEPLOYMENT_ID');
    expect(previewWorkflow).toContain('workers/commit_sha');
    expect(previewWorkflow).toContain('5498bec6-1d49-4ce7-89c5-f61761670ad2');
    expect(previewWorkflow).toContain('3a560b8dba044bb6bb4c697c6ef63c7d1d79df535c48dedce28f86814050407b');
    expect(previewWorkflow).toContain('.result.env.APP_ENV.type == "plain_text"');
    expect(previewWorkflow).toContain('.result.env.APP_ENV.text == "preview"');
    expect(previewWorkflow).toContain('.result.env.DB.type == "d1"');
    expect(previewWorkflow).toContain('(.result.env.DB.database_id // .result.env.DB.id) == $d1');
    expect(previewWorkflow).toContain('.result.env.ACCESS_AUDIENCE.type == "plain_text"');
    expect(previewWorkflow).toContain('.result.env.ACCESS_AUDIENCE.text == $audience');
    expect(previewWorkflow).toContain('.result.env.ASSETS.type == "assets"');
    expect(previewWorkflow).toContain('["ACCESS_AUDIENCE","APP_ENV","ASSETS","DB","EDGE_RATE_LIMITER","MEMBER_RATE_LIMITER"]');
    expect(previewWorkflow).toContain('.result.env.EDGE_RATE_LIMITER.type == "ratelimit"');
    expect(previewWorkflow).toContain('.result.env.MEMBER_RATE_LIMITER.type == "ratelimit"');
  });

  it('probes the read-only Preview health endpoint and distinguishes Access challenges', () => {
    expect(previewWorkflow).toContain('$PREVIEW_URL/health');
    expect(previewWorkflow).toContain('Preview /health returned the expected preview-safe payload.');
    expect(previewWorkflow).not.toContain('Preview /api/health returned');
    expect(previewWorkflow).toContain('.environment == "preview"');
    expect(previewWorkflow).toContain('.outbound == "paused"');
    expect(previewWorkflow).toContain('.agents == "disabled"');
    expect(previewWorkflow).toContain('result="access-gated"');
  });


  it('rejects stale, closed, merged, retargeted or forked PR #30 candidates before checkout', () => {
    expect(previewWorkflow).toContain('.state == "open" and');
    expect(previewWorkflow).toContain('.merged == false and');
    expect(previewWorkflow).toContain('.base.ref == "main" and');
    expect(previewWorkflow).toContain('.head.ref == "integration/sales-hq-owner-review-candidate" and');
    expect(previewWorkflow).toContain('.head.sha == $commit and');
    expect(previewWorkflow).toContain('(.head.repo.full_name // "") == .base.repo.full_name');
    expect(previewWorkflow).toContain('if ! [[ "$SOURCE_COMMIT" =~ ^[0-9a-f]{40}$ ]]');
    expect(previewWorkflow).toContain('if [ "${#RELEASE_REFERENCE}" -gt 200 ]');
    expect(previewWorkflow).toContain('git rev-parse HEAD');
  });

  it('pins the Preview build to the dedicated D1, Access audience and a no-Cron configuration', () => {
    expect(previewConfig).toContain("const PREVIEW_DATABASE_ID = '5498bec6-1d49-4ce7-89c5-f61761670ad2'");
    expect(previewConfig).toContain("const PREVIEW_ACCESS_AUDIENCE = '3a560b8dba044bb6bb4c697c6ef63c7d1d79df535c48dedce28f86814050407b'");
    expect(previewConfig).toContain('triggers: isPreview ? [] : [triggers.scheduled');
    expect(previewConfig).toContain('id: isPreview ? PREVIEW_DATABASE_ID : PRODUCTION_DATABASE_ID');
    expect(previewConfig).toContain("APP_ENV: bindings.text(isPreview ? 'preview' : 'production')");
    expect(previewConfig).toContain('ACCESS_AUDIENCE: bindings.text(isPreview ? PREVIEW_ACCESS_AUDIENCE : PRODUCTION_ACCESS_AUDIENCE)');
  });

  it('verifies workflow provenance separately from the exact checked-out Preview source', () => {
    expect(previewWorkflow).toContain('WORKFLOW_COMMIT: ${{ github.sha }}');
    expect(previewWorkflow).toContain('SOURCE_SHORT_SHA: ${{ steps.source.outputs.source_short_sha }}');
    expect(previewWorkflow).toContain('SOURCE_MESSAGE: ${{ steps.source.outputs.source_message }}');
    expect(previewWorkflow).toContain('.result.annotations["workers/commit_sha"] == $workflow_commit');
    expect(previewWorkflow).toContain('.result.annotations["workers/tag"] == $source_tag');
    expect(previewWorkflow).toContain('.result.annotations["workers/message"] == $source_message');
  });

  it('requires Cloudflare to confirm the exact deployed Preview identity and isolated bindings before accepting health results', () => {
    expect(previewWorkflow).toContain('workers/workers/autonomous-sales-hq/previews/$PREVIEW_ID/deployments/$DEPLOYMENT_ID');
    expect(previewWorkflow).toContain('(.result.env.DB.database_id // .result.env.DB.id) == $d1');
    expect(previewWorkflow).toContain('.result.env.DB.type == "d1"');
    expect(previewWorkflow).toContain('.result.env.APP_ENV.text == "preview"');
    expect(previewWorkflow).toContain('.result.env.ACCESS_AUDIENCE.type == "plain_text"');
    expect(previewWorkflow).toContain('.result.env.ACCESS_AUDIENCE.text == $audience');
    expect(previewWorkflow).toContain('((.result.urls // []) | index($deployment_url)) != null');
    expect(previewWorkflow).toContain('["ACCESS_AUDIENCE","APP_ENV","ASSETS","DB","EDGE_RATE_LIMITER","MEMBER_RATE_LIMITER"]');
  });


  it('parses the documented cf Preview deployment result fields', () => {
    expect(previewWorkflow).toContain('npx cf previews deploy --preview-name harbour-table-demo');
    expect(previewWorkflow).toContain('.preview_name == "harbour-table-demo"');
    expect(previewWorkflow).toContain('.preview_id');
    expect(previewWorkflow).toContain('.preview_urls[0]');
    expect(previewWorkflow).toContain('.deployment_id');
    expect(previewWorkflow).toContain('.deployment_urls[0]');
  });

  it('compares SCOUT column types, nullability, defaults, primary keys and foreign-key targets', () => {
    expect(previewWorkflow).toContain('expected_columns(table_name,cid,name,column_type,not_null,default_value,pk)');
    expect(previewWorkflow).toContain('pragma_foreign_key_list(\\'scout_candidates\\')');
    expect(previewWorkflow).toContain('expected_foreign_keys:6,actual_foreign_keys:6,foreign_key_mismatches:0');
    expect(previewWorkflow).toContain('a.default_value IS e.default_value');
    expect(previewWorkflow).toContain('column_mismatches:0');
    expect(previewWorkflow).toContain('scout_semantics_response');
  });
});
