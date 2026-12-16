import { describe, expect, it } from 'vitest';
import deployWorkflow from '../.github/workflows/deploy.yml?raw';

describe('production deployment workflow safety', () => {
  it('does not deploy automatically on pushes or pull requests', () => {
    const triggerBlock = deployWorkflow.match(/^on:\s*\n([\s\S]*?)(?=^[A-Za-z][A-Za-z0-9_-]*:|$(?![\s\S]))/m)?.[1] ?? '';

    expect(triggerBlock).toContain('workflow_dispatch:');
    expect(triggerBlock).not.toMatch(/^\s+(push|pull_request|pull_request_target):/m);
  });

  it('allows the deploy job to run only for the main branch', () => {
    expect(deployWorkflow).toMatch(
      /^\s+if:\s*github\.ref\s*==\s*['"]refs\/heads\/main['"]\s*$/m,
    );
  });

  it('keeps production deployment behind a dry run and does not auto-apply D1 migrations', () => {
    expect(deployWorkflow).toContain('npx cf deploy --prebuilt --dry-run');
    expect(deployWorkflow).toContain('npx cf deploy --prebuilt');
    expect(deployWorkflow).not.toMatch(/d1\s+migrations\s+apply/i);
  });
});
