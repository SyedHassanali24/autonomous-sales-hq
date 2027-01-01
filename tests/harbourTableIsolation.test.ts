import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const demo = readFileSync(new URL('../src/client/HarbourTableDemo.tsx', import.meta.url), 'utf8');

describe('Harbour Table fictional demo isolation', () => {
  it('uses the dashboard main landmark and provides a skip link for each concept', () => {
    expect(demo).not.toContain('<main');
    expect(demo).not.toContain('</main>');
    expect(demo).toContain('className="ht-skip" href="#ht-main"');
    expect(demo).toContain('<div id="ht-main">');
    expect(demo).toContain('className="ac-skip" href="#ac-main"');
    expect(demo).toContain('<div id="ac-main">');
  });

  it('does not make network, telemetry, or outbound-contact calls', () => {
    expect(demo).not.toMatch(/\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b|\bEventSource\b|navigator\.sendBeacon/i);
    expect(demo).not.toMatch(/https?:\/\/|mailto:|tel:/i);
  });

  it('does not submit forms or integrate payment flows', () => {
    expect(demo).not.toMatch(/<form\b|onSubmit\s*=|action\s*=|checkout|stripe|paypal/i);
  });

  it('keeps the enquiry control as a local, non-collecting preview', () => {
    expect(demo).toContain('Demo preview only.');
    expect(demo).toContain('No message was sent and no information was collected.');
  });
});
