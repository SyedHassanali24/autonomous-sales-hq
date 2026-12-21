import { describe, expect, it } from 'vitest';
import ciWorkflow from '../.github/workflows/ci.yml?raw';
import deployWorkflow from '../.github/workflows/deploy.yml?raw';
import previewWorkflow from '../.github/workflows/preview-harbour-table.yml?raw';

describe('GitHub Actions runner compatibility and deterministic installs', () => {
  const workflows = [ciWorkflow, deployWorkflow, previewWorkflow];

  it('uses Node 24-compatible checkout and setup-node action majors', () => {
    for (const workflow of workflows) {
      expect(workflow).toContain('actions/checkout@v7');
      expect(workflow).toContain('actions/setup-node@v7');
      expect(workflow).not.toContain('actions/checkout@v4');
      expect(workflow).not.toContain('actions/setup-node@v4');
    }
  });

  it('pins the same Node.js toolchain across release workflows', () => {
    for (const workflow of workflows) {
      expect(workflow).toContain('node-version: 22.23.0');
    }
  });

  it('uses lockfile installation and vulnerability audit before build/deploy', () => {
    for (const workflow of workflows) {
      expect(workflow).toContain('npm ci --no-audit --no-fund');
      expect(workflow).toContain('npm audit --audit-level=high');
    }
  });
});
