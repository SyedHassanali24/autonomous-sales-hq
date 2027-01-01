import { describe, expect, it, vi } from 'vitest';
import { getIdentityRateLimitKey, isRateLimited, type RateLimitBinding } from '../src/shared/rateLimit';

describe('Cloudflare Worker Rate Limiting helper', () => {
  it('does not block local/test environments where no binding is configured', async () => {
    await expect(isRateLimited(undefined, 'edge:127.0.0.1')).resolves.toBe(false);
  });

  it('fails closed when a deployed environment requires a binding that is missing', async () => {
    await expect(isRateLimited(undefined, 'edge:127.0.0.1', true)).resolves.toBe(true);
  });

  it('rejects an empty identity key even when the optional local/test binding is absent', async () => {
    await expect(isRateLimited(undefined, '')).resolves.toBe(true);
  });

  it('fails closed when a configured limiter receives an empty identity key', async () => {
    const limit = vi.fn(async () => ({ success: true }));
    await expect(isRateLimited({ limit }, '')).resolves.toBe(true);
    expect(limit).not.toHaveBeenCalled();
  });

  it('allows a request when the Cloudflare binding reports success', async () => {
    const limit = vi.fn(async () => ({ success: true }));
    await expect(isRateLimited({ limit }, 'edge:127.0.0.1')).resolves.toBe(false);
    expect(limit).toHaveBeenCalledWith({ key: 'edge:127.0.0.1' });
  });

  it('blocks a request when the Cloudflare binding reports that the budget is exhausted', async () => {
    const limit = vi.fn(async () => ({ success: false }));
    await expect(isRateLimited({ limit }, 'member:owner-1')).resolves.toBe(true);
    expect(limit).toHaveBeenCalledWith({ key: 'member:owner-1' });
  });

  it('fails closed when a configured limiter returns a malformed response', async () => {
    const binding = {
      limit: async () => null,
    } as unknown as RateLimitBinding;
    await expect(isRateLimited(binding, 'member:owner-1')).resolves.toBe(true);
  });

  it('fails closed when a configured Cloudflare rate-limit binding throws', async () => {
    const binding: RateLimitBinding = {
      limit: async () => { throw new Error('simulated binding outage'); },
    };
    await expect(isRateLimited(binding, 'member:owner-1')).resolves.toBe(true);
  });

  it('fails closed when a configured Cloudflare rate-limit binding rejects unexpectedly', async () => {
    const binding: RateLimitBinding = {
      limit: async () => Promise.reject(new Error('simulated unavailable binding')),
    };
    await expect(isRateLimited(binding, 'member:owner-1')).resolves.toBe(true);
  });
});

describe('stable opaque identity rate-limit keys', () => {
  it('prefers the stable Cloudflare Access user UUID', async () => {
    await expect(getIdentityRateLimitKey('access-user-123', 'owner@example.test')).resolves.toBe('user:access-user-123');
  });

  it('uses a deterministic opaque digest when the Access JWT has no user UUID', async () => {
    const first = await getIdentityRateLimitKey(undefined, 'owner@example.test');
    const second = await getIdentityRateLimitKey(undefined, 'owner@example.test');
    expect(first).toBe(second);
    expect(first).toMatch(/^email:[a-f0-9]{64}$/);
    expect(first).not.toContain('owner@example.test');
  });

  it('does not accept an oversized user UUID as a raw limiter key', async () => {
    const key = await getIdentityRateLimitKey('x'.repeat(129), 'owner@example.test');
    expect(key).toMatch(/^email:[a-f0-9]{64}$/);
  });
});
