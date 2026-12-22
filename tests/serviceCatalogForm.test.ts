import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync(new URL('../src/client/App.tsx', import.meta.url), 'utf8');

describe('Services catalog form limits', () => {
  it('keeps service name and description within Worker API limits', () => {
    expect(app).toContain('Service name<input required minLength={2} maxLength={100}');
    expect(app).toContain('Description<textarea maxLength={2000}');
    expect(app).toContain('Minimum price<input type="number" min="0" max="9007199254740991" step="1"');
    expect(app).toContain('Maximum price<input type="number" min="0" max="9007199254740991" step="1"');
  });

  it('keeps package name, description, and included scope within Worker API limits', () => {
    expect(app).toContain('Package name<input required minLength={2} maxLength={100}');
    expect(app).toContain('Description<input maxLength={1500}');
    expect(app).toContain('Included scope (up to 30 items, 200 characters each)<textarea maxLength={6029}');
  });

  it('marks package price as PKR and constrains it to safe minor-unit precision', () => {
    expect(app).toContain('Price (PKR)<input required type="number" min="0" max="90071992547409.9" step="0.01"');
  });

  it('limits delivery days to non-negative whole safe integers', () => {
    expect(app).toContain('Delivery days minimum<input type="number" min="0" max="9007199254740991" step="1"');
    expect(app).toContain('Delivery days maximum<input type="number" min="0" max="9007199254740991" step="1"');
  });

  it('prevalidates service and package input before sending API requests', () => {
    expect(app).toContain('Number.isSafeInteger(value)');
    expect(app).toContain('Maximum price cannot be lower than minimum price.');
    expect(app).toContain('Number.isSafeInteger(priceMinor)');
    expect(app).toContain('scopeItems.length>30||scopeItems.some(item=>item.length>200)');
    expect(app).toContain('deliveryMax<deliveryMin');
  });
});
