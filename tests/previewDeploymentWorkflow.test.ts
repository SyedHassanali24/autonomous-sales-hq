import { describe, expect, it } from 'vitest';
import previewWorkflow from '../.github/workflows/preview-harbour-table.yml?raw';

describe('integrated Preview deployment workflow safety', () => {
  const dispatchBlock =
    previewWorkflow.match(/^on:\s*\n([\s\S]*?)(?=^permissions:)/m)?.[1] ?? '';

  it('is manual-only and never deploys from routine pushes or pull requests', () => {
    expect(dispatchBlock).toContain('workflow_dispatch:');
    expect(dispatchBlock).not.toMatch(/^\s+(push|pull_request|pull_request_target):/m);
  });

  it('requires all four explicit Preview attestations, defaulting to false', () => {
    for (const input of [
      'preview_ledger_reconciled',
      'preview_migration_0010_applied',
      'preview_migration_0011_applied',
      'preview_deploy_approved',
    ]) {
      const block = dispatchBlock.slice(dispatchBlock.indexOf(input));
      expect(block).toMatch(/required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
    }
    expect(previewWorkflow).toContain('inputs.preview_ledger_reconciled == true');
    expect(previewWorkflow).toContain('inputs.preview_migration_0010_applied == true');
    expect(previewWorkflow).toContain('inputs.preview_migration_0011_applied == true');
    expect(previewWorkflow).toContain('inputs.preview_deploy_approved == true');
  });

  it('can run only when the repository owner dispatches or re-runs from the candidate branch', () => {
    expect(previewWorkflow).toContain("github.ref == 'refs/heads/integration/sales-hq-owner-review-candidate'");
    expect(previewWorkflow).toContain("github.actor == 'SyedHassanali24'");
    expect(previewWorkflow).toContain("github.triggering_actor == 'SyedHassanali24'");
  });

  it('rechecks the exact PR head after dry-run and immediately before the only Preview upload', () => {
    const dryRun = previewWorkflow.indexOf('- name: Dry-run isolated Worker Preview deployment');
    const finalPrCheck = previewWorkflow.indexOf('- name: Recheck independent approval and exact PR #30 head immediately before Preview upload');
    const deploy = previewWorkflow.indexOf('- name: Deploy isolated Worker Preview only');
    expect(dryRun).toBeGreaterThan(-1);
    expect(finalPrCheck).toBeGreaterThan(dryRun);
    expect(deploy).toBeGreaterThan(finalPrCheck);

    const finalPrCheckBlock = previewWorkflow.slice(finalPrCheck, deploy);
    expect(finalPrCheckBlock).toContain('/pulls/30');
    expect(finalPrCheckBlock).toContain('.head.sha == $commit');
    expect(finalPrCheckBlock).toContain('(.head.repo.full_name // "") == .base.repo.full_name');
    expect(finalPrCheckBlock).toContain('/pulls/30/reviews?per_page=100&page=$page');
    expect(finalPrCheckBlock).toContain('node scripts/check-independent-pr-approval.mjs "$reviews_json" "$pr_author" "$pr_head_sha"');
    expect(finalPrCheckBlock).toContain('if [ "$review_count" -lt 100 ]; then');
    expect(finalPrCheckBlock).toContain('independent human APPROVED review on the exact current PR #30 head');

    const actualPreviewDeploys = previewWorkflow.match(
      /npx cf previews deploy --preview-name harbour-table-demo(?! --dry-run)/g,
    ) ?? [];
    expect(actualPreviewDeploys).toHaveLength(1);
    expect(previewWorkflow).not.toMatch(/^\s*npx\s+(wrangler|cf)\s+deploy\b/m);
  });

  it('pins deployment to the exact open, unmerged PR #30 candidate head', () => {
    expect(previewWorkflow).toContain('/pulls/30');
    expect(previewWorkflow).toContain('.state == "open"');
    expect(previewWorkflow).toContain('.merged == false');
    expect(previewWorkflow).toContain('.head.ref == "integration/sales-hq-owner-review-candidate"');
    expect(previewWorkflow).toContain('.head.sha == $commit');
    expect(previewWorkflow).toContain('ref: ${{ inputs.source_commit }}');
    expect(previewWorkflow).toContain('git rev-parse HEAD');
  });

  it('verifies isolated Preview D1, Access audience, APP_ENV and disabled Cron', () => {
    expect(previewWorkflow).toContain('5498bec6-1d49-4ce7-89c5-f61761670ad2');
    expect(previewWorkflow).toContain('PREVIEW_ACCESS_AUDIENCE');
    expect(previewWorkflow).toContain("APP_ENV: bindings.text(isPreview ? 'preview' : 'production')");
    expect(previewWorkflow).toContain('triggers: isPreview ? [] : [triggers.scheduled');
    expect(previewWorkflow).toContain('.result.env.APP_ENV.text == "preview"');
    expect(previewWorkflow).toContain('.result.env.DB.type == "d1"');
    expect(previewWorkflow).toContain('.result.env.ACCESS_AUDIENCE.text == $audience');
  });

  it('verifies isolated Preview edge and member rate-limit bindings', () => {
    expect(previewWorkflow).toContain("EDGE_RATE_LIMITER: bindings.rateLimit({");
    expect(previewWorkflow).toContain("MEMBER_RATE_LIMITER: bindings.rateLimit({");
    expect(previewWorkflow).toContain("namespace: isPreview ? '91812001' : '91812002'");
    expect(previewWorkflow).toContain("namespace: isPreview ? '91812003' : '91812004'");
    expect(previewWorkflow).toContain('.result.env.EDGE_RATE_LIMITER.type == "ratelimit"');
    expect(previewWorkflow).toContain('.result.env.EDGE_RATE_LIMITER.namespace_id == "91812001"');
    expect(previewWorkflow).toContain('.result.env.EDGE_RATE_LIMITER.simple.limit == 120');
    expect(previewWorkflow).toContain('.result.env.MEMBER_RATE_LIMITER.type == "ratelimit"');
    expect(previewWorkflow).toContain('.result.env.MEMBER_RATE_LIMITER.namespace_id == "91812003"');
    expect(previewWorkflow).toContain('.result.env.MEMBER_RATE_LIMITER.simple.limit == 300');
    expect(previewWorkflow).toContain('["ACCESS_AUDIENCE","APP_ENV","ASSETS","DB","EDGE_RATE_LIMITER","MEMBER_RATE_LIMITER"]');
  });

  it('does not apply migrations and verifies the deployed Preview health payload', () => {
    expect(previewWorkflow).not.toMatch(/d1\s+migrations\s+apply/i);
    expect(previewWorkflow).toContain('"$PREVIEW_URL/api/health"');
    expect(previewWorkflow).not.toContain('"$PREVIEW_URL/health"');
    expect(previewWorkflow).toContain('.environment == "preview"');
    expect(previewWorkflow).toContain('.outbound == "paused"');
    expect(previewWorkflow).toContain('.agents == "disabled"');
  });

  it('checks the live Preview D1 ledger, tax evidence and SCOUT schema read-only before deploying', () => {
    expect(previewWorkflow).toContain('Read-only verify Preview D1 migration ledger and required column');
    expect(previewWorkflow).toContain('/d1/database/$PREVIEW_DATABASE_ID/query');
    expect(previewWorkflow.match(/\.result\[0\]\.meta\.rows_written == 0/g)).toHaveLength(9);
    expect(previewWorkflow).toContain('SELECT migration_id, checksum FROM schema_migrations ORDER BY migration_id');
    for (const migration of [
      '0001_initial',
      '0002_migration_tracking',
      '0003_access_membership',
      '0004_source_registry',
      '0005_sale_verification_and_packages',
      '0006_scheduler_leases_and_retries',
      '0007_manual_csv_import_provenance',
      '0008_discovery_records',
      '0009_owner_reviewed_proposals',
      '0010_proposal_tax_evidence',
      '0011_scout_overpass_adapter',
    ]) {
      expect(previewWorkflow).toContain(migration);
    }
    expect(previewWorkflow).toContain("pragma_table_info('proposals')");
    expect(previewWorkflow).toContain('tax_evidence_ref');
    expect(previewWorkflow).toContain("pragma_table_info('source_registry')");
    expect(previewWorkflow).toContain("name IN ('adapter_id','adapter_enabled')");
    expect(previewWorkflow).toContain("run_columns:13,run_required:13");
    expect(previewWorkflow).toContain("candidate_columns:24,candidate_required:24");
    expect(previewWorkflow).toContain("usage_columns:5,usage_required:5");
    for (const table of ['scout_adapter_runs','scout_candidates','scout_source_daily_usage']) {
      expect(previewWorkflow).toContain(table);
    }
    for (const index of [
      'idx_source_registry_adapter',
      'idx_scout_adapter_runs_quota',
      'idx_scout_candidates_review',
      'idx_scout_candidates_business',
    ]) {
      expect(previewWorkflow).toContain(index);
    }
    expect(previewWorkflow).toContain('type == "TEXT"');
    expect(previewWorkflow).toContain('not_null == 1');
    expect(previewWorkflow).toContain('jq -e --arg expected_default');
    expect(previewWorkflow).toContain('default_value == $expected_default');
    expect(previewWorkflow).toContain("--arg expected_default \"''\"");
    expect(previewWorkflow).toContain('.result[0].meta.rows_written == 0');
    expect(previewWorkflow).toContain('Preview D1 ledger 0001–0011');
    expect(previewWorkflow).toContain('exact SCOUT column definitions');
    expect(previewWorkflow).not.toMatch(/d1\\s+migrations\\s+apply/i);
  });


  it('checks SCOUT index column order/direction, CHECK constraints and candidate uniqueness', () => {
    expect(previewWorkflow).toContain('scout_index_constraints_sql');
    expect(previewWorkflow).toContain('pragma_index_xinfo');
    expect(previewWorkflow).toContain('expected_index_columns:9,actual_index_columns:9,index_column_mismatches:0');
    expect(previewWorkflow).toContain('expected_checks:6,matched_checks:6,check_mismatches:0');
    expect(previewWorkflow).toContain('matched_candidate_unique_constraints:1');
  });


  it('rechecks Preview runtime safety immediately before the final PR check and upload', () => {
    const dryRun = previewWorkflow.indexOf('- name: Dry-run isolated Worker Preview deployment');
    const runtimeSafety = previewWorkflow.indexOf('- name: Recheck Preview runtime safety state immediately before upload');
    const finalPrCheck = previewWorkflow.indexOf('- name: Recheck independent approval and exact PR #30 head immediately before Preview upload');
    const deploy = previewWorkflow.indexOf('- name: Deploy isolated Worker Preview only');

    expect(dryRun).toBeGreaterThan(-1);
    expect(runtimeSafety).toBeGreaterThan(dryRun);
    expect(finalPrCheck).toBeGreaterThan(runtimeSafety);
    expect(deploy).toBeGreaterThan(finalPrCheck);

    const safetyBlock = previewWorkflow.slice(runtimeSafety, finalPrCheck);
    for (const invariant of [
      'agents_globally_paused:"true"',
      'outbound_globally_paused:"true"',
      'non_paused_agents:0',
      'active_tasks:0',
      'automated_sources:0',
      'scout_runs:0',
      'scout_candidates:0',
      'scout_usage_rows:0',
      '.result[0].meta.rows_written == 0',
      'Preview runtime safety preflight failed',
    ]) {
      expect(safetyBlock).toContain(invariant);
    }
    expect(safetyBlock).toContain('--data-binary');
    expect(safetyBlock).toContain('/d1/database/$PREVIEW_DATABASE_ID/query');
  });

});
