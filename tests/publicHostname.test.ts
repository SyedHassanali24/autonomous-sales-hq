import { describe, expect, it } from 'vitest';
import { isPublicHostname } from '../src/shared/publicHostname';

describe('public DNS hostname validation', () => {
  it('accepts normal DNS hostnames and a trailing root dot', () => {
    expect(isPublicHostname('example.com')).toBe(true);
    expect(isPublicHostname('www.brandwala.com')).toBe(true);
    expect(isPublicHostname('EXAMPLE.COM.')).toBe(true);
  });

  it.each([
    '',
    'localhost',
    '127.0.0.1',
    '2130706433',
    '127.1',
    '[::1]',
    '::1',
    'service.local',
    'service.internal',
    'business.example.test',
    'private.invalid',
    'private.example',
    'service.onion',
    'service.arpa',
    'service.alt',
    'bad_host.example.com',
    '-bad.example.com',
    'bad-.example.com',
    'example.123',
    'a'.repeat(64) + '.example.com',
    'x'.repeat(250) + '.com',
  ])('rejects non-public or malformed hostname %s', (hostname) => {
    expect(isPublicHostname(hostname)).toBe(false);
  });
});
