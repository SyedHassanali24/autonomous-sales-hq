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

  it('allows the deploy job only on the candidate branch and only when dispatched/re-run by the owner', () => {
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
    expect(previewWorkflow).toContain('$PREVIEW_URL/api/health');
    expect(previewWorkflow).toContain('Preview /api/health returned the expected preview-safe payload.');
    expect(previewWorkflow).not.toContain('Preview /health returned');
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
    expect(previewWorkflow).toContain('(.result.annotations["workers/message"] | split("\\\\n")[0]) == $source_message');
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

  it('pins the Preview migration ledger to exact checksums through SCOUT migration 0011', () => {
    const expectedMigrations = [
      { migration_id: '0001_initial', checksum: 'c8c856999032fc260f5920a0860844111a7ad837' },
      { migration_id: '0002_migration_tracking', checksum: '16f353671f99ab297f7e5408ec08f127ed675b1f' },
      { migration_id: '0003_access_membership', checksum: 'c63c865268d7323d3e9feb2a82775f43e714fd2a' },
      { migration_id: '0004_source_registry', checksum: 'f23b6cdaff7c2ec3da1752f2908a521ffb7326c1' },
      { migration_id: '0005_sale_verification_and_packages', checksum: '30407ebe0d0bbbdd6a9df8cae5fd4cfe894d63c8' },
      { migration_id: '0006_scheduler_leases_and_retries', checksum: '1fa5fc3dd1b62c0a199471df89172dc6537974a7' },
      { migration_id: '0007_manual_csv_import_provenance', checksum: 'e090db74e54715653d9caead0debb3eb815ab296' },
      { migration_id: '0008_discovery_records', checksum: 'dd1793fb9adb16d364cf28aa397d61a4f78d9d1d' },
      { migration_id: '0009_owner_reviewed_proposals', checksum: '22fce502e012518d87a1954ecf12b08e54a28bad' },
      { migration_id: '0010_proposal_tax_evidence', checksum: '6c66ece7007e3283ccb6b5cadc6769c74d69cc67' },
      { migration_id: '0011_scout_overpass_adapter', checksum: 'aa4a0def8bf5429b94327e02a11f07ac54cb2b7e' },
    ];

    for (const migration of expectedMigrations) {
      expect(previewWorkflow).toContain(JSON.stringify(migration));
    }
    expect(previewWorkflow).toContain('([.result[0].results[]? | {migration_id, checksum}] | sort_by(.migration_id)) == $expected');
    expect(previewWorkflow).toContain('.result[0].meta.rows_written == 0');
    expect(previewWorkflow).toContain('Preview D1 migration-ledger response did not match the expected 0001–0011 read-only snapshot.');
  });

  it('keeps every Preview D1 preflight query read-only and does not execute SQL writes', () => {
    const zeroWriteChecks = previewWorkflow.split('.result[0].meta.rows_written == 0').length - 1;
    expect(zeroWriteChecks).toBe(8);

    const uppercaseWorkflow = previewWorkflow.toUpperCase();
    for (const forbiddenSql of [
      'INSERT INTO ',
      'UPDATE ',
      'DELETE FROM ',
      'ALTER TABLE ',
      'DROP TABLE ',
      'CREATE TABLE ',
    ]) {
      expect(uppercaseWorkflow).not.toContain(forbiddenSql);
    }
    expect(uppercaseWorkflow).not.toContain('D1 MIGRATIONS APPLY');
  });

  it('compares SCOUT column types, nullability, defaults, primary keys and foreign-key targets', () => {
    expect(previewWorkflow).toContain('expected_columns(table_name,cid,name,column_type,not_null,default_value,pk)');
    expect(previewWorkflow).toContain("pragma_foreign_key_list('scout_candidates')");
    expect(previewWorkflow).toContain('expected_foreign_keys:6,actual_foreign_keys:6,foreign_key_mismatches:0');
    expect(previewWorkflow).toContain('a.default_value IS e.default_value');
    expect(previewWorkflow).toContain('column_mismatches:0');
    expect(previewWorkflow).toContain('scout_semantics_response');
  });
});
