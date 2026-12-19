import { describe, expect, it } from 'vitest';
import ciWorkflow from '../.github/workflows/ci.yml?raw';
import deployWorkflow from '../.github/workflows/deploy.yml?raw';
import previewWorkflow from '../.github/workflows/preview-harbour-table.yml?raw';

describe('GitHub Actions runtime compatibility', () => {
  const workflows = [ciWorkflow, deployWorkflow, previewWorkflow];

  it('uses the Node 24-compatible checkout and setup-node action majors', () => {
    for (const workflow of workflows) {
      expect(workflow).toContain('actions/checkout@v7');
      expect(workflow).toContain('actions/setup-node@v7');
      expect(workflow).not.toMatch(/actions\/(?:checkout|setup-node)@v4\b/);
    }
  });

  it('keeps the project Node.js toolchain pinned consistently', () => {
    for (const workflow of workflows) {
      expect(workflow).toContain('node-version: 22.23.0');
    }
  });
});
