import { describe, expect, it } from 'vitest';
import { canAutomateSource } from '../src/shared/sources';

describe('approved source automation gate', () => {
  it('allows only an approved documented API with HTTPS terms', () => {
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'approved',automationAllowed:true,
      termsUrl:'https://example.org/terms',
    })).toBe(true);
  });

  it('blocks manual research and unreviewed sources', () => {
    expect(canAutomateSource({
      accessMethod:'manual_research',status:'approved',automationAllowed:true,
      termsUrl:'https://example.org/terms',
    })).toBe(false);
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'under_review',automationAllowed:true,
      termsUrl:'https://example.org/terms',
    })).toBe(false);
    expect(canAutomateSource({
      accessMethod:'documented_api',status:'approved',automationAllowed:true,
      termsUrl:'http://example.org/terms',
    })).toBe(false);
  });
});
