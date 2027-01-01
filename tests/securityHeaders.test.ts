import { describe, expect, it } from 'vitest';
import { withAssetSecurityHeaders, withSecurityHeaders } from '../src/worker/index';

describe('Worker security response headers and asset caching', () => {
  it('keeps API responses non-cacheable and adds the browser security headers', async () => {
    const response = withSecurityHeaders(new Response('{"ok":true}', {
      headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' },
    }));
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(response.headers.get('content-security-policy')).toContain("script-src 'self'");
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(await response.text()).toBe('{"ok":true}');
  });

  it('keeps the SPA HTML shell non-cacheable while retaining its CSP', async () => {
    const response = withAssetSecurityHeaders(new Response('<!doctype html><html></html>', {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' },
    }));
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(response.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(await response.text()).toContain('<!doctype html>');
  });

  it.each([
    ['application/javascript', 'public, max-age=31536000, immutable'],
    ['text/css', 'public, max-age=31536000, immutable'],
    ['image/svg+xml', 'public, max-age=86400'],
    ['image/webp', 'public, max-age=86400'],
  ])('preserves existing cache policy for static %s assets', async (contentType, cacheControl) => {
    const response = withAssetSecurityHeaders(new Response('static-asset', {
      headers: { 'content-type': contentType, 'cache-control': cacheControl },
    }));
    expect(response.headers.get('cache-control')).toBe(cacheControl);
    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await response.text()).toBe('static-asset');
  });

  it('does not invent a cache policy when the static origin omitted one', () => {
    const response = withAssetSecurityHeaders(new Response('asset', {
      headers: { 'content-type': 'application/javascript' },
    }));
    expect(response.headers.has('cache-control')).toBe(false);
  });
});
