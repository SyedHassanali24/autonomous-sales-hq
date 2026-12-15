import { Hono } from 'hono';

type Bindings = {
  DB: D1Database;
  ASSETS: { fetch(request: Request): Promise<Response> };
};

const api = new Hono<{ Bindings: Bindings }>();

api.get('/health', (c) => c.json({
  app: 'Autonomous Sales HQ',
  phase: 1,
  outbound: 'paused',
  agents: 'disabled',
  timestamp: new Date().toISOString(),
}));

api.all('*', (c) => c.json({
  error: 'PHASE_NOT_IMPLEMENTED',
  message: 'This API route is not enabled in the foundation release.',
}, 501));

function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('referrer-policy', 'strict-origin-when-cross-origin');
  headers.set('x-frame-options', 'DENY');
  headers.set('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request: Request, env: Bindings): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const path = url.pathname.slice(4) || '/';
      const apiRequest = new Request(new URL(path + url.search, request.url), request);
      return withSecurityHeaders(await api.fetch(apiRequest, env));
    }
    return withSecurityHeaders(await env.ASSETS.fetch(request));
  },
};