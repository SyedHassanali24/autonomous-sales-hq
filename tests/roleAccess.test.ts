import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { canViewDemoLab, type WorkspaceRole } from '../src/shared/roleAccess';

const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

describe('Harbour Table Demo Lab access', () => {
  it('allows only the owner role', () => {
    const roles: WorkspaceRole[] = ['owner', 'admin', 'operator', 'viewer'];

    for (const role of roles) {
      expect(canViewDemoLab(role), role).toBe(role === 'owner');
    }
  });

  it('denies missing role information by default', () => {
    expect(canViewDemoLab(null)).toBe(false);
    expect(canViewDemoLab(undefined)).toBe(false);
  });

  it('uses the shared owner check for both navigation and component rendering', () => {
    expect(app).toContain("if(item.name==='Demo Lab'&&!canViewDemoLab(myRole)) return null;");
    expect(app).toContain("{section==='Demo Lab'&&canViewDemoLab(myRole)&&<HarbourTableDemo/>}");
  });
});
