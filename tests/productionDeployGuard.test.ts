import { describe, expect, it } from 'vitest';
import { hasIndependentLatestApproval, type PullRequestReview } from '../scripts/check-independent-pr-approval.mjs';
import deployWorkflow from '../.github/workflows/deploy.yml?raw';

describe('production deployment workflow safety', () => {
  const dispatchBlock =
    deployWorkflow.match(/^on:\s*\n([\s\S]*?)(?=^permissions:)/m)?.[1] ?? '';

  it('does not deploy automatically on pushes or pull requests', () => {
    expect(dispatchBlock).toContain('workflow_dispatch:');
    expect(dispatchBlock).not.toMatch(/^\s+(push|pull_request|pull_request_target):/m);
  });

  it('requires a release reference, merged PR, exact commit and explicit owner attestations', () => {
    expect(dispatchBlock).toMatch(/release_reference:[\s\S]*?required:\s*true[\s\S]*?type:\s*string/);
    expect(dispatchBlock).toMatch(/release_pr_number:[\s\S]*?required:\s*true[\s\S]*?type:\s*number/);
    expect(dispatchBlock).toMatch(/source_commit:[\s\S]*?required:\s*true[\s\S]*?type:\s*string/);
    expect(dispatchBlock).toMatch(/owner_approved:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
    expect(dispatchBlock).toMatch(/production_migration_0010_applied:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
    expect(dispatchBlock).toMatch(/production_migration_0011_applied:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
    expect(dispatchBlock).toMatch(/production_schema_verified:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
    expect(deployWorkflow).toContain("if: github.ref == 'refs/heads/main' && github.actor == 'SyedHassanali24' && github.triggering_actor == 'SyedHassanali24' && inputs.owner_approved == true && inputs.production_migration_0010_applied == true && inputs.production_migration_0011_applied == true && inputs.production_schema_verified == true");
  });

  it('restricts release dispatches and re-runs to the repository owner account', () => {
    expect(deployWorkflow).toContain("github.actor == 'SyedHassanali24'");
    expect(deployWorkflow).toContain("github.triggering_actor == 'SyedHassanali24'");
  });

  it('requires an independent human approval tied to the exact PR head before checkout or deploy', () => {
    const approvalStep = deployWorkflow.indexOf(
      '- name: Require an independent latest approval on the exact merged PR head',
    );
    const checkout = deployWorkflow.indexOf('- name: Checkout exact approved production commit');
    const deploy = deployWorkflow.indexOf('      - name: Deploy Worker');
    expect(approvalStep).toBeGreaterThan(-1);
    expect(checkout).toBeGreaterThan(approvalStep);
    expect(deploy).toBeGreaterThan(checkout);

    const approvalBlock = deployWorkflow.slice(approvalStep, checkout);
    expect(approvalBlock).toContain('/pulls/$RELEASE_PR_NUMBER/reviews?per_page=100&page=$page');
    expect(approvalBlock).toContain("pr_head_sha=\"$(jq -er '.head.sha' <<< \"$pr_json\")\"");
    expect(approvalBlock).toContain("pr_merge_commit_sha=\"$(jq -er '.merge_commit_sha' <<< \"$pr_json\")\"");
    expect(approvalBlock).toContain('if [ "$pr_merge_commit_sha" != "$SOURCE_COMMIT" ]; then');
    expect(approvalBlock).toContain('jq -s \'.\' "$reviews_file" > "$reviews_json"');
    expect(approvalBlock).toContain('node scripts/check-independent-pr-approval.mjs "$reviews_json" "$pr_author" "$pr_head_sha"');
    expect(approvalBlock).toContain('Review approvals must target the PR head SHA; the merge commit is verified separately.');
    expect(approvalBlock).toContain('if [ "$review_count" -lt 100 ]; then');
    expect(approvalBlock).toContain('any reviewer whose latest submitted state is CHANGES_REQUESTED blocks release.');
  });

  it('allows the deploy job to run only for the main branch', () => {
    expect(deployWorkflow).toMatch(/^\s+if:\s*github\.ref\s*==\s*['"]refs\/heads\/main['"]/m);
  });

  it('verifies that the selected PR is merged into main at the exact requested commit', () => {
    expect(deployWorkflow).toContain('pull-requests: read');
    expect(deployWorkflow).toContain('/pulls/$RELEASE_PR_NUMBER');
    expect(deployWorkflow).toContain('.state == "closed"');
    expect(deployWorkflow).toContain('.merged == true');
    expect(deployWorkflow).toContain('.base.ref == "main"');
    expect(deployWorkflow).toContain('.merge_commit_sha == $commit');
    expect(deployWorkflow).toContain('(.base.repo.full_name == .head.repo.full_name)');
    expect(deployWorkflow).toContain('^ [0-9a-f]{40}$'.replace(' ', ''));
  });

  it('enforces a non-empty release reference with a 200-character maximum', () => {
    expect(deployWorkflow).toContain("if [ -z \"$(printf '%s' \"$RELEASE_REFERENCE\" | tr -d '[:space:]')\" ] || [ \"${#RELEASE_REFERENCE}\" -gt 200 ]; then");
    expect(deployWorkflow).toContain('A non-empty release reference of at most 200 characters is required.');
  });
  it('rechecks the latest independent human approval and exact merged commit immediately before upload', () => {
    const dryRun = deployWorkflow.indexOf('npx cf deploy --prebuilt --dry-run');
    const finalCheck = deployWorkflow.indexOf('Recheck independent approval and exact merged commit immediately before upload');
    const deploy = deployWorkflow.indexOf('      - name: Deploy Worker');
    expect(dryRun).toBeGreaterThan(-1);
    expect(finalCheck).toBeGreaterThan(dryRun);
    expect(deploy).toBeGreaterThan(finalCheck);

    const finalGate = deployWorkflow.slice(finalCheck, deploy);
    expect(finalGate).toContain('/pulls/$RELEASE_PR_NUMBER');
    expect(finalGate).toContain('.state == "closed"');
    expect(finalGate).toContain('.merged == true');
    expect(finalGate).toContain('.merge_commit_sha == $commit');
    expect(finalGate).toContain('.base.repo.full_name == $repository');
    expect(finalGate).toContain('.head.repo.full_name == $repository');
    expect(finalGate).toContain('/pulls/$RELEASE_PR_NUMBER/reviews?per_page=100&page=$page');
    expect(finalGate).toContain(`pr_head_sha="$(jq -er '.head.sha' <<< "$pr_json")"`);
    expect(finalGate).toContain('node scripts/check-independent-pr-approval.mjs "$reviews_json" "$pr_author" "$pr_head_sha"');
    expect(finalGate).toContain('The latest independent human approval is no longer valid');
    expect(finalGate).toContain('/git/ref/heads/main');
    expect(finalGate).toContain('.object.sha == $commit');
    expect(finalGate.indexOf('node scripts/check-independent-pr-approval.mjs')).toBeLessThan(
      finalGate.lastIndexOf('/git/ref/heads/main'),
    );
  });

  it('rechecks live Production safety before final approval and upload', () => {
    const safety = deployWorkflow.indexOf(
      'Recheck Production runtime safety state before final upload authorization',
    );
    const finalApproval = deployWorkflow.indexOf(
      'Recheck independent approval and exact merged commit immediately before upload',
    );
    const deploy = deployWorkflow.indexOf('      - name: Deploy Worker');
    expect(safety).toBeGreaterThan(-1);
    expect(finalApproval).toBeGreaterThan(safety);
    expect(deploy).toBeGreaterThan(finalApproval);

    const safetyGate = deployWorkflow.slice(safety, finalApproval);
    expect(safetyGate).toContain('PRODUCTION_DATABASE_ID: dfbfb388-1e4a-454c-975f-9d66e3dc8428');
    expect(safetyGate).toContain('/d1/database/$PRODUCTION_DATABASE_ID/query');
    expect(safetyGate).toContain("setting_key='agents_globally_paused'");
    expect(safetyGate).toContain("setting_key='outbound_globally_paused'");
    expect(safetyGate).toContain("COUNT(*) FROM agents WHERE enabled <> 0 OR status <> 'paused'");
    expect(safetyGate).toContain("COUNT(*) FROM tasks WHERE status IN ('queued','running')");
    expect(safetyGate).toContain('automation_allowed <> 0 OR adapter_enabled <> 0 OR adapter_id IS NOT NULL');
    expect(safetyGate).toContain('COUNT(*) FROM scout_adapter_runs');
    expect(safetyGate).toContain('COUNT(*) FROM scout_candidates');
    expect(safetyGate).toContain('COUNT(*) FROM scout_source_daily_usage');
    expect(safetyGate).toContain('.result[0].meta.rows_written == 0');
    expect(safetyGate).toContain('.result[0].meta.changed_db == false');
    expect(safetyGate).toContain('outbound_globally_paused:"true"');
    expect(safetyGate).toContain('non_paused_agents:0');
    expect(safetyGate).toContain('active_tasks:0');
    expect(safetyGate).toContain('automated_sources:0');
    expect(safetyGate).toContain('scout_runs:0');
    expect(safetyGate).toContain('scout_candidates:0');
    expect(safetyGate).toContain('scout_usage_rows:0');
  });

  it('checks out and verifies the exact approved production commit before building', () => {
    expect(deployWorkflow).toContain('ref: ${{ inputs.source_commit }}');
    expect(deployWorkflow).toContain('git rev-parse HEAD');
    expect(deployWorkflow).toContain('Checked-out source does not match the approved production commit.');
  });

  it('verifies the live Production D1 ledger and required schema read-only before dry-run or deploy', () => {
    expect(deployWorkflow).toContain('Read-only verify Production D1 migration ledger and required column');
    expect(deployWorkflow).toContain('dfbfb388-1e4a-454c-975f-9d66e3dc8428');
    expect(deployWorkflow).toContain('/d1/database/$PRODUCTION_DATABASE_ID/query');
    expect(deployWorkflow).toContain('SELECT migration_id, checksum FROM schema_migrations ORDER BY migration_id');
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
      expect(deployWorkflow).toContain(migration);
    }
    expect(deployWorkflow).toContain("pragma_table_info('proposals')");
    expect(deployWorkflow).toContain('tax_evidence_ref');
    expect(deployWorkflow).toContain('type == "TEXT"');
    expect(deployWorkflow).toContain('not_null == 1');
    expect(deployWorkflow).toContain('source_columns_sql');
    expect(deployWorkflow).toContain('scout_tables_sql');
    expect(deployWorkflow).toContain('scout_columns_sql');
    expect(deployWorkflow).toContain('expected_columns(table_name,cid,name,column_type,not_null,default_value,pk)');
    expect(deployWorkflow).toContain("pragma_foreign_key_list('scout_candidates')");
    expect(deployWorkflow).toContain('expected_foreign_keys:6,actual_foreign_keys:6,foreign_key_mismatches:0');
    expect(deployWorkflow).toContain('a.default_value IS e.default_value');
    expect(deployWorkflow).toContain('column_mismatches:0');
    expect(deployWorkflow).toContain('scout_semantics_response');

    expect(deployWorkflow).toContain('scout_indexes_sql');
    expect(deployWorkflow).toContain('run_columns:13,run_required:13');
    expect(deployWorkflow).toContain('candidate_columns:24,candidate_required:24');
    expect(deployWorkflow).toContain('usage_columns:5,usage_required:5');
    expect(deployWorkflow).toContain('exact SCOUT column definitions');
    expect(deployWorkflow).toContain("default_value == \"''\"");
    expect(deployWorkflow.indexOf('Read-only verify Production D1')).toBeLessThan(
      deployWorkflow.indexOf('Validate deployment (dry run)'),
    );
    expect(deployWorkflow.match(/\.result\[0\]\.meta\.rows_written == 0/g)).toHaveLength(9);
    expect(deployWorkflow).toContain('ledger_sql="SELECT migration_id, checksum FROM schema_migrations ORDER BY migration_id"');
    expect(deployWorkflow).toContain('column_sql="SELECT name, type,');
    expect(deployWorkflow).not.toMatch(/(?:INSERT\s+INTO|UPDATE\s+|DELETE\s+FROM|ALTER\s+TABLE|DROP\s+TABLE|CREATE\s+TABLE)/i);
    expect(deployWorkflow).not.toContain('/d1/database/$PRODUCTION_DATABASE_ID/export');
  });

  it('preflights the exact Preview/Production rate-limit namespaces and budgets before dry run', () => {
    expect(deployWorkflow).toContain('Verify Production rate-limit configuration before deploy');
    expect(deployWorkflow).toContain("namespace: isPreview ? '91812001' : '91812002'");
    expect(deployWorkflow).toContain("namespace: isPreview ? '91812003' : '91812004'");
    expect(deployWorkflow).toContain('simple: { limit: 120, period: 60 }');
    expect(deployWorkflow).toContain('simple: { limit: 300, period: 60 }');
    expect(deployWorkflow.indexOf('Verify Production rate-limit configuration before deploy')).toBeLessThan(
      deployWorkflow.indexOf('Validate deployment (dry run)'),
    );
  });

  it('records the exact approved source on the active Production version and verifies full traffic provenance', () => {
    const deployStep = deployWorkflow.indexOf('      - name: Deploy Worker');
    const provenanceStep = deployWorkflow.indexOf('Verify active Production version provenance and traffic through Cloudflare API');
    const settingsStep = deployWorkflow.indexOf('Verify deployed Production settings and rate-limit bindings through Cloudflare API');
    expect(deployStep).toBeGreaterThan(-1);
    expect(provenanceStep).toBeGreaterThan(deployStep);
    expect(settingsStep).toBeGreaterThan(provenanceStep);
    const deployBlock = deployWorkflow.slice(deployStep, provenanceStep);
    expect(deployBlock).toContain('--tag "$RELEASE_VERSION_TAG"');
    expect(deployBlock).toContain('--message "$RELEASE_VERSION_MESSAGE"');
    expect(deployBlock).toContain('RELEASE_VERSION_TAG="sha-${SOURCE_COMMIT}"');
    expect(deployBlock).toContain('RELEASE_VERSION_MESSAGE="Production release PR #${RELEASE_PR_NUMBER} source ${SOURCE_COMMIT}"');

    const provenanceBlock = deployWorkflow.slice(provenanceStep, settingsStep);
    expect(provenanceBlock).toContain('/workers/scripts/$WORKER_NAME/deployments?per_page=1');
    expect(provenanceBlock).toContain('.result.deployments[0].versions[0].percentage == 100');
    expect(provenanceBlock).toContain('/workers/workers/$WORKER_NAME/versions/$version_id');
    expect(provenanceBlock).toContain('.result.annotations["workers/tag"] == $tag');
    expect(provenanceBlock).toContain('.result.annotations["workers/message"] == $message');
    expect(provenanceBlock).toContain('Cloudflare confirms active Production traffic is 100% on the exact approved source commit version.');
  });

  it('reads back the deployed Production Worker and verifies exact D1, Access and rate-limit bindings', () => {
    expect(deployWorkflow).toContain('Verify deployed Production settings and rate-limit bindings through Cloudflare API');
    expect(deployWorkflow).toContain('/workers/scripts/$WORKER_NAME/settings');
    expect(deployWorkflow).toContain('.name == "APP_ENV" and .type == "plain_text" and .text == "production"');
    expect(deployWorkflow).toContain('.name == "ACCESS_AUDIENCE" and .type == "plain_text" and .text == $audience');
    expect(deployWorkflow).toContain('.name == "EDGE_RATE_LIMITER" and .type == "ratelimit" and .namespace_id == "91812002"');
    expect(deployWorkflow).toContain('([.result.bindings[]? | .name] | sort) == ["ACCESS_AUDIENCE","APP_ENV","ASSETS","DB","EDGE_RATE_LIMITER","MEMBER_RATE_LIMITER"]');
    expect(deployWorkflow).toContain('.name == "MEMBER_RATE_LIMITER" and .type == "ratelimit" and .namespace_id == "91812004"');
    expect(deployWorkflow).toContain('.simple.limit == 120 and .simple.period == 60');
    expect(deployWorkflow).toContain('.simple.limit == 300 and .simple.period == 60');
    expect(deployWorkflow.indexOf('Deploy Worker')).toBeLessThan(
      deployWorkflow.indexOf('Verify deployed Production settings and rate-limit bindings'),
    );
  });

  it('smoke-tests Production health and confirms the database plus both safety pauses after deployment', () => {
    const settingsStep = deployWorkflow.indexOf('Verify deployed Production settings and rate-limit bindings through Cloudflare API');
    const healthStep = deployWorkflow.indexOf('Smoke-test Production health and confirm safety pauses');
    expect(settingsStep).toBeGreaterThan(-1);
    expect(healthStep).toBeGreaterThan(settingsStep);

    const healthBlock = deployWorkflow.slice(healthStep);
    expect(healthBlock).toContain('https://autonomous-sales-hq.eastwala12.workers.dev');
    expect(healthBlock).toContain('$PRODUCTION_URL/api/health');
    expect(healthBlock).not.toContain('$PRODUCTION_URL/health');
    expect(healthBlock).toContain('.environment == "production"');
    expect(healthBlock).toContain('.database == "ready"');
    expect(healthBlock).toContain('.outbound == "paused"');
    expect(healthBlock).toContain('.agents == "disabled"');
    expect(healthBlock).toContain('Worker version and bindings are verified, but owner-authenticated browser health QA remains pending.');
    expect(healthBlock).toContain('301|302|303|307|308|401|403)');
  });

  it('keeps production deployment behind a dry run and does not auto-apply D1 migrations', () => {
    expect(deployWorkflow).toContain('npx cf deploy --prebuilt --dry-run');
    expect(deployWorkflow).toContain('npx cf deploy --prebuilt');
    expect(deployWorkflow).not.toMatch(/d1\s+migrations\s+apply/i);
  });

  it('checks SCOUT index column order/direction, CHECK constraints and candidate uniqueness', () => {
    expect(deployWorkflow).toContain('scout_index_constraints_sql');
    expect(deployWorkflow).toContain('pragma_index_xinfo');
    expect(deployWorkflow).toContain('expected_index_columns:9,actual_index_columns:9,index_column_mismatches:0');
    expect(deployWorkflow).toContain('expected_checks:6,matched_checks:6,check_mismatches:0');
    expect(deployWorkflow).toContain('matched_candidate_unique_constraints:1');
  });

});


describe('independent production PR approval evaluation', () => {
  const head='a'.repeat(40);
  const otherHead='b'.repeat(40);
  const review=(id:number,user:string,state:string,commit:string,submittedAt='2026-12-24T08:00:00Z',type='User'):PullRequestReview=>({
    id,user:{login:user,type},state,commit_id:commit,submitted_at:submittedAt,
  });

  it('accepts a human non-author approval on the exact current head', () => {
    expect(hasIndependentLatestApproval([review(1,'reviewer','APPROVED',head)],'author',head)).toBe(true);
  });

  it('rejects self-approval and bot approval', () => {
    expect(hasIndependentLatestApproval([review(1,'author','APPROVED',head)],'author',head)).toBe(false);
    expect(hasIndependentLatestApproval([review(2,'automation[bot]','APPROVED',head,'2026-12-24T08:00:00Z','Bot')],'author',head)).toBe(false);
  });

  it('rejects approvals attached to an older commit even when they are the reviewer latest state', () => {
    expect(hasIndependentLatestApproval([review(3,'reviewer','APPROVED',otherHead)],'author',head)).toBe(false);
  });

  it('rejects an approval superseded by a later COMMENTED, CHANGES_REQUESTED or DISMISSED review', () => {
    for(const state of ['COMMENTED','CHANGES_REQUESTED','DISMISSED']) {
      const reviews=[
        review(4,'reviewer','APPROVED',head,'2026-12-24T08:00:00Z'),
        review(5,'reviewer',state,head,'2026-12-24T08:01:00Z'),
      ];
      expect(hasIndependentLatestApproval(reviews,'author',head)).toBe(false);
    }
  });

  it('uses submitted_at and review id rather than API array order', () => {
    const reviews=[
      review(8,'reviewer','COMMENTED',head,'2026-12-24T08:02:00Z'),
      review(7,'reviewer','APPROVED',head,'2026-12-24T08:01:00Z'),
    ];
    expect(hasIndependentLatestApproval(reviews,'author',head)).toBe(false);
  });

  it('ignores pending drafts and still accepts a submitted latest approval', () => {
    const reviews=[
      review(9,'reviewer','APPROVED',head,'2026-12-24T08:00:00Z'),
      {...review(10,'reviewer','PENDING',head,'2026-12-24T08:03:00Z'),submitted_at:null},
    ];
    expect(hasIndependentLatestApproval(reviews,'author',head)).toBe(true);
  });

  it('accepts another independent reviewer when one reviewer’s approval is stale or superseded', () => {
    const reviews=[
      review(11,'reviewer-a','APPROVED',otherHead),
      review(12,'reviewer-b','APPROVED',head,'2026-12-24T08:02:00Z'),
    ];
    expect(hasIndependentLatestApproval(reviews,'author',head)).toBe(true);
  });

  it('blocks release for any reviewer latest CHANGES_REQUESTED state until that reviewer supersedes it', () => {
    const reviews = [
      review(15,'reviewer-a','APPROVED',head,'2026-12-24T08:00:00Z'),
      review(16,'reviewer-b','CHANGES_REQUESTED',head,'2026-12-24T08:01:00Z'),
    ];
    expect(hasIndependentLatestApproval(reviews,'author',head)).toBe(false);

    const superseded = [
      ...reviews,
      review(17,'reviewer-b','COMMENTED',head,'2026-12-24T08:02:00Z'),
    ];
    expect(hasIndependentLatestApproval(superseded,'author',head)).toBe(true);
  });

  it('fails closed for malformed inputs and missing reviewer identities', () => {
    expect(hasIndependentLatestApproval(null as unknown as PullRequestReview[],'author',head)).toBe(false);
    expect(hasIndependentLatestApproval([review(13,'','APPROVED',head)],'author',head)).toBe(false);
    expect(hasIndependentLatestApproval([review(14,'reviewer','APPROVED','not-a-git-sha')],'author',head)).toBe(false);

    const validApproval = review(18,'reviewer-a','APPROVED',head);
    const malformedChangeRequest = {
      ...review(19,'reviewer-b','CHANGES_REQUESTED',head),
      submitted_at: null,
    };
    expect(hasIndependentLatestApproval([validApproval,malformedChangeRequest],'author',head)).toBe(false);
    expect(hasIndependentLatestApproval([
      validApproval,
      {...review(20,'reviewer-b','CHANGES_REQUESTED',head),user:null},
    ],'author',head)).toBe(false);
  });

  it('normalizes reviewer logins case-insensitively when choosing the latest state', () => {
    const reviews = [
      review(21,'Reviewer','APPROVED',head,'2026-12-24T08:00:00Z'),
      review(22,'reviewer','COMMENTED',head,'2026-12-24T08:01:00Z'),
    ];
    expect(hasIndependentLatestApproval(reviews,'author',head)).toBe(false);
  });
});
