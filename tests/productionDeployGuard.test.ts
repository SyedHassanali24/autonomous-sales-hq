import { describe, expect, it } from 'vitest';
import deployWorkflow from '../.github/workflows/deploy.yml?raw';

describe('production deployment workflow safety', () => {
  const dispatchBlock =
    deployWorkflow.match(/^on:\s*\n([\s\S]*?)(?=^permissions:)/m)?.[1] ?? '';

  it('does not deploy automatically on pushes or pull requests', () => {
    expect(dispatchBlock).toContain('workflow_dispatch:');
    expect(dispatchBlock).not.toMatch(/^\s+(push|pull_request|pull_request_target):/m);
  });

  it('requires a release reference and explicit owner and schema attestations', () => {
    expect(dispatchBlock).toMatch(
      /release_reference:[\s\S]*?required:\s*true[\s\S]*?type:\s*string/,
    );
    expect(dispatchBlock).toMatch(
      /owner_approved:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/,
    );
    expect(dispatchBlock).toMatch(
      /production_schema_verified:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/,
    );
    expect(deployWorkflow).toContain(
      "if: github.ref == 'refs/heads/main' && github.actor == 'SyedHassanali24' && github.triggering_actor == 'SyedHassanali24' && inputs.owner_approved == true && inputs.production_schema_verified == true",
    );
    expect(deployWorkflow).toContain('RELEASE_REFERENCE');
    expect(deployWorkflow).toContain('"$RELEASE_REFERENCE"');
    expect(deployWorkflow).toContain('RELEASE_PR_NUMBER');
    expect(deployWorkflow).toContain('SOURCE_COMMIT');
    expect(deployWorkflow).toContain('/pulls/$RELEASE_PR_NUMBER');
    expect(deployWorkflow).toContain('.merged == true');
    expect(deployWorkflow).toContain('.merge_commit_sha == $commit');
    expect(deployWorkflow).toContain('ref: ${{ inputs.source_commit }}');
    expect(deployWorkflow).toContain('git rev-parse HEAD');
  });

  it('restricts release dispatches and re-runs to the repository owner account', () => {
    expect(deployWorkflow).toContain("github.actor == 'SyedHassanali24'");
    expect(deployWorkflow).toContain("github.triggering_actor == 'SyedHassanali24'");
  });

  it('allows the deploy job to run only for the main branch', () => {
    expect(deployWorkflow).toMatch(
      /^\s+if:\s*github\.ref\s*==\s*['"]refs\/heads\/main['"]/m,
    );
  });

  it('keeps production deployment behind a dry run and does not auto-apply D1 migrations', () => {
    expect(deployWorkflow).toContain('npx cf deploy --prebuilt --dry-run');
    expect(deployWorkflow).toContain('npx cf deploy --prebuilt');
    expect(deployWorkflow).not.toMatch(/d1\s+migrations\s+apply/i);
  });
});
