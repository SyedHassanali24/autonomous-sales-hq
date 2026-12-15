import { describe, expect, it } from 'vitest';
import { canAccess, normalizeEmail, isValidEmail } from '../src/shared/access';

describe('Cloudflare Access identity helpers', () => {
  it('normalizes email addresses', () => {
    expect(normalizeEmail('  OWNER@Example.COM ')).toBe('owner@example.com');
  });

  it('rejects malformed email addresses', () => {
    expect(isValidEmail('not-an-email')).toBe(false);
    expect(isValidEmail('owner@example.com')).toBe(true);
  });

  it('applies least-privilege role permissions', () => {
    expect(canAccess('owner', 'business_write')).toBe(true);
    expect(canAccess('admin', 'member_manage')).toBe(false);
    expect(canAccess('operator', 'business_write')).toBe(true);
    expect(canAccess('viewer', 'business_write')).toBe(false);
    expect(canAccess('viewer', 'business_read')).toBe(true);
  });
});
