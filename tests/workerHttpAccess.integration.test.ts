import { createTestServer } from '@cloudflare/test-server';
import { bindings } from 'cf/config';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ACCESS_ISSUER = 'https://sales-hq-test.cloudflareaccess.com';
const ACCESS_AUDIENCE = 'sales-hq-http-integration-test';
const ACCESS_KID = 'sales-hq-http-test-key';
const BASE_URL = 'http://sales-hq.test';

const network = setupServer();
const server = createTestServer({
  workers: [{
    projectDir: './',
    envOverrides: {
      DB: bindings.d1({ name: 'sales-hq-http-access-integration-test' }),
      ACCESS_ISSUER: bindings.text(ACCESS_ISSUER),
      ACCESS_AUDIENCE: bindings.text(ACCESS_AUDIENCE),
    },
  }],
});
const worker = server.getWorker<typeof import('../cloudflare.config.ts')>();

const encoder = new TextEncoder();
let signingKeys: CryptoKeyPair;
let publicJwk: JsonWebKey;

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_');
}

function encodeJson(value: unknown): string {
  return base64Url(encoder.encode(JSON.stringify(value)));
}

async function accessToken(email: string): Promise<string> {
  const header = encodeJson({ alg: 'RS256', kid: ACCESS_KID });
  const payload = encodeJson({
    iss: ACCESS_ISSUER,
    aud: ACCESS_AUDIENCE,
    exp: Math.floor(Date.now() / 1000) + 300,
    email,
    name: 'HTTP Integration Test',
  });
  const unsigned = header + '.' + payload;
  const signature = new Uint8Array(await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    signingKeys.privateKey,
    encoder.encode(unsigned),
  ));
  return unsigned + '.' + base64Url(signature);
}

type ApiRequestOptions = {
  method?: string;
  token?: string;
  body?: unknown;
  origin?: string | null;
  contentType?: string;
};

async function apiRequest(path: string, options: ApiRequestOptions = {}): Promise<Response> {
  const headers = new Headers();
  if (options.token) headers.set('cf-access-jwt-assertion', options.token);
  if (options.origin !== null) headers.set('origin', options.origin ?? BASE_URL);
  const init: RequestInit = { method: options.method ?? 'GET', headers };
  if (options.body !== undefined) {
    headers.set('content-type', options.contentType ?? 'application/json');
    init.body = JSON.stringify(options.body);
  }
  return worker.fetch(new Request(BASE_URL + '/api' + path, init));
}

async function seedDatabase(): Promise<D1Database> {
  await worker.applyD1Migrations('DB', { dir: 'database/migrations' });
  const env = await worker.getEnv();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO members(id,email,display_name,role,status) VALUES ('owner-http','owner-http@test.invalid','HTTP Owner','owner','active')"),
    env.DB.prepare("INSERT INTO members(id,email,display_name,role,status) VALUES ('admin-http','admin-http@test.invalid','HTTP Admin','admin','active')"),
    env.DB.prepare("INSERT INTO members(id,email,display_name,role,status) VALUES ('viewer-http','viewer-http@test.invalid','HTTP Viewer','viewer','active')"),
    env.DB.prepare("INSERT INTO members(id,email,display_name,role,status) VALUES ('disabled-http','disabled-http@test.invalid','Disabled Member','operator','disabled')"),
    env.DB.prepare("INSERT INTO businesses(id,name,normalized_name,industry,pipeline_stage) VALUES ('business-http','HTTP Test Business','http test business','services','new')"),
    env.DB.prepare("INSERT INTO proposals(id,business_id,status,currency,total_minor) VALUES ('proposal-http','business-http','approved','PKR',4500000)"),
    env.DB.prepare("INSERT INTO workspace_settings(setting_key,value_json) VALUES ('agents_globally_paused','true')"),
  ]);
  return env.DB;
}

async function acceptProposal(token: string): Promise<Response> {
  return apiRequest('/crm/businesses/business-http/deals', {
    method: 'POST',
    token,
    body: {
      proposal_id: 'proposal-http',
      customer_acceptance_ref: 'customer-email-acceptance-reference-http',
      owner_confirmed_written_acceptance: true,
      // Client-supplied totals must never override the approved proposal snapshot.
      value_minor: 1,
      currency: 'USD',
    },
  });
}

beforeAll(async () => {
  signingKeys = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  ) as CryptoKeyPair;
  publicJwk = await crypto.subtle.exportKey('jwk', signingKeys.publicKey);
  network.listen({ onUnhandledRequest: 'error' });
  await server.listen();
});

beforeEach(async () => {
  network.use(
    http.get(ACCESS_ISSUER + '/cdn-cgi/access/certs', () => HttpResponse.json({
      keys: [{ ...publicJwk, kid: ACCESS_KID, alg: 'RS256', use: 'sig' }],
    })),
  );
  await seedDatabase();
});

afterEach(async () => {
  network.resetHandlers();
  await server.reset();
});

afterAll(async () => {
  network.close();
  await server.close();
});

describe('Worker HTTP Access and sale routes', () => {
  it('rejects requests without Cloudflare Access identity and malformed JWTs', async () => {
    const missing = await apiRequest('/auth/me');
    expect(missing.status).toBe(401);
    expect(await missing.json()).toMatchObject({ error: 'ACCESS_NOT_CONFIGURED' });

    const malformed = await apiRequest('/auth/me', { token: 'not.a.valid-jwt' });
    expect(malformed.status).toBe(401);
    expect(await malformed.json()).toMatchObject({ error: 'ACCESS_NOT_CONFIGURED' });
  });

  it('rejects a correctly signed Access identity that is not an active workspace member', async () => {
    const response = await apiRequest('/auth/me', { token: await accessToken('disabled-http@test.invalid') });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: 'MEMBER_NOT_AUTHORIZED' });
  });

  it('returns the authenticated workspace member for a valid signed Access JWT', async () => {
    const response = await apiRequest('/auth/me', { token: await accessToken('owner-http@test.invalid') });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      member: { id: 'owner-http', email: 'owner-http@test.invalid', role: 'owner', status: 'active' },
    });
  });

  it('keeps health public while reporting actual local D1 readiness', async () => {
    const response = await apiRequest('/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      database: 'ready',
      outbound: 'paused',
      agents: 'disabled',
    });
  });

  it('rejects cross-origin and non-JSON state-changing requests after authentication', async () => {
    const token = await accessToken('owner-http@test.invalid');
    const crossOrigin = await apiRequest('/crm/businesses/business-http/deals', {
      method: 'POST',
      token,
      origin: 'https://attacker.invalid',
      body: {},
    });
    expect(crossOrigin.status).toBe(403);
    expect(await crossOrigin.json()).toMatchObject({ error: 'INVALID_ORIGIN' });

    const nonJson = await apiRequest('/crm/businesses/business-http/deals', {
      method: 'POST',
      token,
      contentType: 'text/plain',
      body: 'not-json',
    });
    expect(nonJson.status).toBe(400);
    expect(await nonJson.json()).toMatchObject({ error: 'JSON_CONTENT_TYPE_REQUIRED' });
  });

  it('blocks admins from accepting a customer proposal', async () => {
    const response = await acceptProposal(await accessToken('admin-http@test.invalid'));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: 'OWNER_REQUIRED' });
  });

  it('serializes simultaneous HTTP acceptance requests into one deal and one audit trail', async () => {
    const token = await accessToken('owner-http@test.invalid');
    const [first, second] = await Promise.all([acceptProposal(token), acceptProposal(token)]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);

    const db = await worker.getEnv().then((env) => env.DB);
    const deals = await db.prepare("SELECT COUNT(*) AS count FROM deals WHERE proposal_id='proposal-http' AND status='pending_payment'").first<{count:number}>();
    const events = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='customer_acceptance_recorded'").first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='deal_acceptance_recorded'").first<{count:number}>();
    const deal = await db.prepare("SELECT value_minor,currency,status FROM deals WHERE proposal_id='proposal-http'").first<{value_minor:number;currency:string;status:string}>();

    expect(deals?.count).toBe(1);
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
    expect(deal).toEqual({ value_minor: 4500000, currency: 'PKR', status: 'pending_payment' });
  });

  it('blocks admins from payment verification and requires the owner cleared-funds attestation', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const accepted = await acceptProposal(ownerToken);
    expect(accepted.status).toBe(201);
    const created = await accepted.json() as { id: string };

    const paymentBody = {
      payment_evidence_ref: 'bank-statement-entry-http-test-2026-12-18',
      paid_at: '2026-12-18T10:00:00.000Z',
      owner_confirmed_payment_cleared: true,
    };
    const adminAttempt = await apiRequest('/crm/deals/' + created.id + '/verify-payment', {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body: paymentBody,
    });
    expect(adminAttempt.status).toBe(403);
    expect(await adminAttempt.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const missingAttestation = await apiRequest('/crm/deals/' + created.id + '/verify-payment', {
      method: 'POST',
      token: ownerToken,
      body: { ...paymentBody, owner_confirmed_payment_cleared: false },
    });
    expect(missingAttestation.status).toBe(400);
    expect(await missingAttestation.json()).toMatchObject({ error: 'OWNER_CLEARED_PAYMENT_ATTESTATION_REQUIRED' });

    const verified = await apiRequest('/crm/deals/' + created.id + '/verify-payment', {
      method: 'POST',
      token: ownerToken,
      body: paymentBody,
    });
    expect(verified.status).toBe(200);
    expect(await verified.json()).toMatchObject({ success: true, status: 'won', verification_status: 'verified' });

    const duplicate = await apiRequest('/crm/deals/' + created.id + '/verify-payment', {
      method: 'POST',
      token: ownerToken,
      body: paymentBody,
    });
    expect(duplicate.status).toBe(409);

    const db = await worker.getEnv().then((env) => env.DB);
    const deal = await db.prepare('SELECT status,verification_status,payment_evidence_ref,verified_by_member_id FROM deals WHERE id=?').bind(created.id)
      .first<{status:string;verification_status:string;payment_evidence_ref:string;verified_by_member_id:string}>();
    const events = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='sale_payment_verified'").first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='sale_payment_verified'").first<{count:number}>();

    expect(deal).toMatchObject({
      status: 'won',
      verification_status: 'verified',
      payment_evidence_ref: paymentBody.payment_evidence_ref,
      verified_by_member_id: 'owner-http',
    });
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
  });
});
