import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/client/harbour-table-demo.css', import.meta.url), 'utf8');

function customColor(name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  if (!match) throw new Error(`Missing CSS color token: ${name}`);
  return match[1].toLowerCase();
}

function ruleColor(selector: string, property: string): string {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`Missing CSS selector: ${selector}`);
  const end = css.indexOf('}', start);
  const block = css.slice(start, end < 0 ? css.length : end);
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = block.match(new RegExp(`${escaped}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  if (!match) throw new Error(`Missing ${property} color in ${selector}`);
  return match[1].toLowerCase();
}

function luminance(hex: string): number {
  const channels = [0, 2, 4].map((offset) => {
    const value = Number.parseInt(hex.slice(offset + 1, offset + 3), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function expectAa(foreground: string, background: string, label: string): void {
  expect(
    contrastRatio(foreground, background),
    `${label}: ${foreground} on ${background} must meet WCAG AA 4.5:1`,
  ).toBeGreaterThanOrEqual(4.5);
}

describe('Harbour Table demo text contrast', () => {
  it('keeps the accent readable across light section and badge surfaces', () => {
    const accent = customColor('--ht-accent');
    const surfaces = [
      customColor('--ht-paper'),
      customColor('--ht-card'),
      '#e9e9dc',
      '#e7e9df',
      '#f1eee5',
      '#f2e5d9',
    ];

    surfaces.forEach((surface) => expectAa(accent, surface, 'Accent text'));
  });

  it('keeps muted body text readable across the main light surfaces', () => {
    const muted = customColor('--ht-muted');
    const surfaces = [
      customColor('--ht-paper'),
      customColor('--ht-card'),
      '#e9e9dc',
      '#e7e9df',
      '#f1eee5',
    ];

    surfaces.forEach((surface) => expectAa(muted, surface, 'Muted text'));
  });

  it('keeps menu indices and menu tags readable', () => {
    expectAa(ruleColor('.ht-menu-number', 'color'), customColor('--ht-card'), 'Menu index');
    expectAa(ruleColor('.ht-menu-tag', 'color'), ruleColor('.ht-menu-tag', 'background'), 'Menu tag');
  });

  it('keeps footer supporting text readable on the dark footer', () => {
    expectAa(ruleColor('.ht-footer p', 'color'), customColor('--ht-ink'), 'Footer supporting text');
  });
  it('keeps both concept navigation links keyboard-friendly and comfortably tappable on mobile', () => {
    expect(css).toContain('.ht-nav a { min-height: 44px; display: inline-flex;');
    expect(css).toContain('.ac-nav a { min-height:44px; display:inline-flex;');
    expect(css).toContain('.ht-nav { display: flex; flex-wrap: wrap;');
    expect(css).toContain('.ac-nav { display:flex; flex-wrap:wrap;');
  });

  it('keeps Alto concept accent and muted text readable across light surfaces', () => {
    const accent = customColor('--ac-accent');
    const muted = customColor('--ac-muted');
    const surfaces = [
      customColor('--ac-paper'),
      customColor('--ac-card'),
      '#e9e5db',
      '#e9e6dc',
      '#f1eee6',
    ];
    surfaces.forEach((surface) => {
      expectAa(accent, surface, 'Alto accent text');
      expectAa(muted, surface, 'Alto muted text');
    });
    expectAa(ruleColor('.ac-project-meta span:last-child', 'color'), customColor('--ac-card'), 'Project type label');
  });

});
