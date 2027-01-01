import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const config = readFileSync(new URL('../cloudflare.config.ts', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../src/worker/index.ts', import.meta.url), 'utf8');

describe('Cloudflare Worker request rate-limit configuration', () => {
  it('uses separate Preview and Production namespaces for edge ingress and members', () => {
    expect(config).toContain('EDGE_RATE_LIMITER: bindings.rateLimit({');
    expect(config).toContain('MEMBER_RATE_LIMITER: bindings.rateLimit({');
    expect(config).toContain("APP_ENV: bindings.text(isPreview ? 'preview' : 'production')");
    expect(config).toContain("namespace: isPreview ? '91812001' : '91812002'");
    expect(config).toContain("namespace: isPreview ? '91812003' : '91812004'");
    expect(config).toContain('simple: { limit: 120, period: 60 }');
    expect(config).toContain('simple: { limit: 300, period: 60 }');
  });

  it('does not apply shared-IP throttling before validating Access identity', () => {
    const middlewareStart = worker.indexOf("api.use('*', async (c, next) => {");
    const accessVerification = worker.indexOf('const access = (c.executionCtx', middlewareStart);
    const firstIpGuard = worker.indexOf("isRateLimited(c.env.EDGE_RATE_LIMITER, 'edge:' + clientIp, Boolean(c.env.APP_ENV))", middlewareStart);
    expect(middlewareStart).toBeGreaterThan(-1);
    expect(accessVerification).toBeGreaterThan(middlewareStart);
    expect(firstIpGuard).toBeGreaterThan(accessVerification);
  });

  it('uses the shared-IP budget only in invalid or unavailable identity branches', () => {
    const middlewareStart = worker.indexOf("api.use('*', async (c, next) => {");
    const middlewareEnd = worker.indexOf("api.get('/auth/state'", middlewareStart);
    const middleware = worker.slice(middlewareStart, middlewareEnd);
    const ipGuards = [...middleware.matchAll(/isRateLimited\(c\.env\.EDGE_RATE_LIMITER, 'edge:' \+ clientIp, Boolean\(c\.env\.APP_ENV\)\)/g)]
      .map((match) => match.index ?? -1);
    const unavailable = middleware.indexOf("return c.json({ error: 'ACCESS_IDENTITY_UNAVAILABLE' }");
    const notConfigured = middleware.indexOf("return c.json({ error: 'ACCESS_NOT_CONFIGURED'");
    const invalid = middleware.indexOf("return c.json({ error: 'ACCESS_IDENTITY_INVALID' }");
    expect(ipGuards).toHaveLength(3);
    expect(ipGuards[0]).toBeLessThan(unavailable);
    expect(unavailable).toBeLessThan(ipGuards[1]);
    expect(ipGuards[1]).toBeLessThan(notConfigured);
    expect(notConfigured).toBeLessThan(ipGuards[2]);
    expect(ipGuards[2]).toBeLessThan(invalid);
  });

  it('applies the member budget only after validating the signed Access identity', () => {
    const middlewareStart = worker.indexOf("api.use('*', async (c, next) => {");
    const validEmail = worker.indexOf("if (!validEmail(email))", middlewareStart);
    const memberGuard = worker.indexOf("isRateLimited(c.env.MEMBER_RATE_LIMITER, identityKey, Boolean(c.env.APP_ENV))", middlewareStart);
    const authStateBootstrapBypass = worker.indexOf("if (c.req.path === '/auth/state' || c.req.path === '/auth/bootstrap')", middlewareStart);
    expect(validEmail).toBeGreaterThan(middlewareStart);
    expect(memberGuard).toBeGreaterThan(validEmail);
    expect(authStateBootstrapBypass).toBeGreaterThan(memberGuard);
  });

  it('protects the public health endpoint with the edge budget before its D1 readiness reads', () => {
    const healthStart = worker.indexOf("api.get('/health'");
    const firstDatabaseRead = worker.indexOf("c.env.DB.prepare('SELECT 1 AS ready')", healthStart);
    const edgeGuard = worker.indexOf("isRateLimited(c.env.EDGE_RATE_LIMITER, 'edge:' + clientIp, Boolean(c.env.APP_ENV))", healthStart);
    expect(edgeGuard).toBeGreaterThan(healthStart);
    expect(firstDatabaseRead).toBeGreaterThan(edgeGuard);
  });

  it('requires an environment-aware guard on every Worker rate-limit call site', () => {
    const calls = worker.split('\n').filter((line) => line.includes('isRateLimited('));
    expect(calls).toHaveLength(5);
    expect(calls.every((line) => line.includes('Boolean(c.env.APP_ENV)'))).toBe(true);
  });

  it('returns HTTP 429 with Retry-After when either budget is exhausted', () => {
    expect(worker.match(/\}, 429, \{ 'Retry-After': '60' \}\)/g)).toHaveLength(5);
    expect(worker).toContain("error: 'RATE_LIMITED'");
  });
});
