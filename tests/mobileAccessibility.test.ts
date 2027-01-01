import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/client/styles.css', import.meta.url), 'utf8');

describe('mobile navigation and keyboard accessibility', () => {
  it('names the primary navigation landmark and icon-only navigation buttons', () => {
    expect(app).toContain('<nav aria-label="Primary navigation">');
    expect(app).toContain('aria-label={item.name}');
    expect(app).toContain('title={item.name}');
    expect(app).toContain("aria-current={section===item.name?'page':undefined}");
  });

  it('keeps a visible keyboard focus indicator on interactive controls', () => {
    expect(styles).toContain(':where(a,button,input,select,textarea,[tabindex]):focus-visible');
    expect(styles).toContain('outline:2px solid #b8b2ff');
    expect(styles).toContain('outline-offset:3px');
  });

  it('keeps the compact mobile navigation and horizontally scrollable data tables', () => {
    expect(styles).toContain('@media(max-width:760px)');
    // The minified CSS groups this selector with other mobile-only selectors.
    expect(styles).toContain('.nav-item span');
    expect(styles).toMatch(/\.nav-item span[^}]*display:none/);
    expect(styles).toContain('.table-scroll{width:100%;overflow:auto}');
    expect(styles).toContain('.data-table{width:100%;border-collapse:collapse;min-width:620px}');
  });
});
