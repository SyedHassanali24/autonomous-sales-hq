import { describe, expect, it } from 'vitest';
import previewWorkflow from '../.github/workflows/preview-harbour-table.yml?raw';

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
    expect(triggerBlock).toMatch(/preview_deploy_approved:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
  });

  it('allows the deploy job only on main and only when dispatched/re-run by the owner', () => {
    expect(previewWorkflow).toContain("github.ref == 'refs/heads/main'");
    expect(previewWorkflow).toContain("github.actor == 'SyedHassanali24'");
    expect(previewWorkflow).toContain("github.triggering_actor == 'SyedHassanali24'");
    expect(previewWorkflow).toContain('inputs.preview_ledger_reconciled == true');
    expect(previewWorkflow).toContain('inputs.preview_migration_0010_applied == true');
    expect(previewWorkflow).toContain('inputs.preview_deploy_approved == true');
  });

  it('deploys only the isolated Preview and never executes database migrations', () => {
    expect(previewWorkflow).toContain('npx cf previews deploy --preview-name harbour-table-demo');
    expect(previewWorkflow).not.toMatch(/d1\s+migrations\s+apply/i);
    expect(previewWorkflow).not.toMatch(/cf\s+deploy\s+--prebuilt(\s|$)/m);
  });
});
