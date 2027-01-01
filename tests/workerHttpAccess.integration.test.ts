import { createTestServer } from '@cloudflare/test-server';
import { createContactFingerprint } from '../src/shared/contactFingerprint';
import { karachiDateOnly } from '../src/shared/karachiDateTime';
import { SCOUT_QUOTA_RESERVATION_SQL } from '../src/shared/scoutQuota';
import { SCOUT_OVERPASS_ENDPOINT } from '../src/shared/scoutOverpass';
import salesWorker, { api } from '../src/worker/index';
import { bindings } from 'cf/config';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ACCESS_ISSUER = 'https://sparkling-hall-9f28.cloudflareaccess.com';
const ACCESS_AUDIENCE = 'sales-hq-http-integration-test';
const ACCESS_KID = 'sales-hq-http-test-key';
const BASE_URL = 'http://sales-hq.test';

const network = setupServer();
const server = createTestServer({
  workers: [{
    projectDir: './',
    envOverrides: {
      DB: bindings.d1({ name: 'sales-hq-http-access-integration-test' }),
      ACCESS_AUDIENCE: bindings.text(ACCESS_AUDIENCE),
    },
  }],
});
const worker = server.getWorker<typeof import('../cloudflare.config.ts')>();
let testDatabase: D1Database;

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

async function accessToken(email: string, claims: Record<string, unknown> = {}): Promise<string> {
  const header = encodeJson({ alg: 'RS256', kid: ACCESS_KID });
  const payload = encodeJson({
    iss: ACCESS_ISSUER,
    aud: ACCESS_AUDIENCE,
    exp: Math.floor(Date.now() / 1000) + 300,
    email,
    name: 'HTTP Integration Test',
    ...claims,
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
  contentLength?: string;
  extraHeaders?: Record<string,string>;
};

async function apiRequest(path: string, options: ApiRequestOptions = {}) {
  const headers: Record<string, string> = { ...options.extraHeaders };
  if (options.token) headers['cf-access-jwt-assertion'] = options.token;
  if (options.origin !== null) headers.origin = options.origin ?? BASE_URL;
  if (options.body !== undefined) headers['content-type'] = options.contentType ?? 'application/json';
  if (options.contentLength !== undefined) headers['content-length'] = options.contentLength;
  const init = {
    method: options.method ?? 'GET',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  };
  return worker.fetch(BASE_URL + '/api' + path, init);
}

type D1BatchInstrumentation = {
  failOnBatch?: number;
  beforeBatch?: (batchNumber:number) => Promise<void> | void;
  afterBatch?: (batchNumber:number) => Promise<void> | void;
};

function instrumentD1Batch(db:D1Database, options:D1BatchInstrumentation):D1Database {
  let batchCount=0;
  return new Proxy(db,{
    get(target,property) {
      if(property==='batch') {
        return async (...args:unknown[]) => {
          batchCount++;
          if(batchCount===options.failOnBatch) {
            throw new Error('TEST_INJECTED_D1_BATCH_FAILURE');
          }
          await options.beforeBatch?.(batchCount);
          const result=await Reflect.apply(target.batch,target,args) as unknown;
          await options.afterBatch?.(batchCount);
          return result;
        };
      }
      const value=Reflect.get(target,property,target);
      return typeof value==='function'?value.bind(target):value;
    },
  }) as D1Database;
}

function instrumentSourceRegistryReadBarrier(db:D1Database,requiredReads=2):D1Database {
  let readCount=0;
  let release!:()=>void;
  const barrier=new Promise<void>(resolve=>{release=resolve;});
  const wrapStatement=(statement:D1PreparedStatement):D1PreparedStatement=>new Proxy(statement,{
    get(inner,method) {
      if(method==='bind') {
        return (...parameters:unknown[]) => wrapStatement(
          Reflect.apply(inner.bind,inner,parameters) as D1PreparedStatement,
        );
      }
      if(method==='first') {
        return async (...parameters:unknown[]) => {
          const snapshot=await Reflect.apply(inner.first,inner,parameters) as unknown;
          readCount++;
          if(readCount>=requiredReads) release();
          await barrier;
          return snapshot;
        };
      }
      const value=Reflect.get(inner,method,inner);
      return typeof value==='function'?value.bind(inner):value;
    },
  });
  return new Proxy(db,{
    get(target,property) {
      if(property==='prepare') {
        return (...args:unknown[]) => {
          const statement=Reflect.apply(target.prepare,target,args) as D1PreparedStatement;
          if(typeof args[0]!=='string'||args[0].trim()!=='SELECT * FROM source_registry WHERE id=?') return statement;
          return wrapStatement(statement);
        };
      }
      const value=Reflect.get(target,property,target);
      return typeof value==='function'?value.bind(target):value;
    },
  }) as D1Database;
}

async function directApiRequest(
  path: string,
  options: ApiRequestOptions = {},
  instrumentDatabase?: (db:D1Database)=>D1Database,
) {
  const headers: Record<string, string> = {};
  if (options.token) headers['cf-access-jwt-assertion'] = options.token;
  if (options.origin !== null) headers.origin = options.origin ?? BASE_URL;
  if (options.body !== undefined) headers['content-type'] = options.contentType ?? 'application/json';
  if (options.contentLength !== undefined) headers['content-length'] = options.contentLength;
  const request = new Request(BASE_URL + path, {
    method: options.method ?? 'GET',
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const env = await worker.getEnv();
  const testEnv=instrumentDatabase?{...env,DB:instrumentDatabase(env.DB)}:env;
  // Run Hono in Node so MSW can deterministically intercept the provider fetch.
  // The real Worker entrypoint still uses this same exported API object.
  return api.fetch(request, testEnv, {} as ExecutionContext);
}

async function seedDatabase(): Promise<D1Database> {
  await worker.applyD1Migrations('DB', { dir: 'database/migrations' });
  const env = await worker.getEnv();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO members(id,email,display_name,role,status) VALUES ('owner-http','owner-http@test.invalid','HTTP Owner','owner','active')"),
    env.DB.prepare("INSERT INTO members(id,email,display_name,role,status) VALUES ('admin-http','admin-http@test.invalid','HTTP Admin','admin','active')"),
    env.DB.prepare("INSERT INTO members(id,email,display_name,role,status) VALUES ('operator-http','operator-http@test.invalid','HTTP Operator','operator','active')"),
    env.DB.prepare("INSERT INTO members(id,email,display_name,role,status) VALUES ('viewer-http','viewer-http@test.invalid','HTTP Viewer','viewer','active')"),
    env.DB.prepare("INSERT INTO members(id,email,display_name,role,status) VALUES ('disabled-http','disabled-http@test.invalid','Disabled Member','operator','disabled')"),
    env.DB.prepare("INSERT INTO businesses(id,name,normalized_name,industry,pipeline_stage) VALUES ('business-http','HTTP Test Business','http test business','services','new')"),
    env.DB.prepare("INSERT INTO contacts(id,business_id,display_name,role_title,business_email,business_phone,public_source_url) VALUES ('contact-http','business-http','Test Decision Maker','Owner','decision-maker@example.com',NULL,'https://business.example.com/contact')"),
    env.DB.prepare("INSERT INTO proposals(id,business_id,status,currency,total_minor) VALUES ('proposal-http','business-http','approved','PKR',4500000)"),
    env.DB.prepare("INSERT INTO agency_profile(id,legal_name,identity_verified) VALUES (1,'Sales HQ Test Agency',1)"),
    env.DB.prepare("INSERT INTO services(id,name,slug,category,status,description,currency) VALUES ('service-http','Restaurant Website','restaurant-website','web','active','Test service for the proposal API','PKR')"),
    env.DB.prepare("INSERT INTO service_packages(id,service_id,name,description,scope_json,price_minor,currency,status,delivery_days_min,delivery_days_max) VALUES ('package-http','service-http','Starter Website','Website and menu package','[\"Responsive website\",\"Digital menu\"]',4500000,'PKR','active',10,14)"),
    env.DB.prepare("INSERT INTO discovery_records(id,business_id,recorded_by_member_id,interaction_date,interaction_type,decision_maker_status,interest_level,confirmed_need,requested_scope,proposal_requested,proposal_request_evidence,next_step) VALUES ('discovery-http','business-http','owner-http','2026-12-19','in_person','confirmed','high','Customer wants a responsive website and mobile menu.','Responsive website with digital menu',1,'Customer explicitly requested written proposal during owner meeting.','Prepare internal draft for owner review')"),
    env.DB.prepare("INSERT INTO workspace_settings(setting_key,value_json) VALUES ('agents_globally_paused','true') ON CONFLICT(setting_key) DO UPDATE SET value_json='true',updated_at=CURRENT_TIMESTAMP"),
  ]);
  return env.DB;
}

async function acceptProposal(token: string) {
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
  network.listen();
  await server.listen();
});

beforeEach(async () => {
  network.use(
    http.get(ACCESS_ISSUER + '/cdn-cgi/access/certs', () => HttpResponse.json({
      keys: [{ ...publicJwk, kid: ACCESS_KID, alg: 'RS256', use: 'sig' }],
    })),
  );
  testDatabase = await seedDatabase();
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
  it('bootstraps exactly one owner and atomically writes its setting and audit under concurrent requests', async () => {
    await testDatabase.prepare("UPDATE members SET status='disabled' WHERE id='owner-http'").run();

    const [firstToken, secondToken] = await Promise.all([
      accessToken('bootstrap-one@test.invalid'),
      accessToken('bootstrap-two@test.invalid'),
    ]);
    const [first, second] = await Promise.all([
      apiRequest('/auth/bootstrap', {
        method: 'POST',
        token: firstToken,
        body: { display_name: 'First Bootstrap Owner' },
      }),
      apiRequest('/auth/bootstrap', {
        method: 'POST',
        token: secondToken,
        body: { display_name: 'Second Bootstrap Owner' },
      }),
    ]);

    expect([first.status, second.status].sort()).toEqual([201, 409]);
    const successful = first.status === 201 ? first : second;
    const rejected = first.status === 409 ? first : second;
    const created = await successful.json() as { state: string; member: { email: string; role: string; status: string } };
    expect(created).toMatchObject({
      state: 'authenticated',
      member: { role: 'owner', status: 'active' },
    });
    expect(['bootstrap-one@test.invalid', 'bootstrap-two@test.invalid']).toContain(created.member.email);
    expect(rejected.status).toBe(409);
    expect(['OWNER_ALREADY_CONFIGURED', 'OWNER_BOOTSTRAP_CONFLICT']).toContain(
      (await rejected.json() as { error: string }).error,
    );

    const owners = await testDatabase.prepare("SELECT id,email,role,status FROM members WHERE role='owner' AND status='active'")
      .all<{id:string;email:string;role:string;status:string}>();
    const setting = await testDatabase.prepare("SELECT value_json FROM workspace_settings WHERE setting_key='owner_bootstrapped'")
      .first<{value_json:string}>();
    const audits = await testDatabase.prepare("SELECT actor_member_id,entity_id FROM audit_log WHERE action='owner_bootstrap'")
      .all<{actor_member_id:string;entity_id:string}>();

    expect(owners.results).toHaveLength(1);
    expect(owners.results?.[0]).toMatchObject({
      id: expect.any(String),
      email: created.member.email,
      role: 'owner',
      status: 'active',
    });
    expect(setting?.value_json).toBe('true');
    expect(audits.results).toHaveLength(1);
    expect(audits.results?.[0]).toMatchObject({
      actor_member_id: owners.results?.[0].id,
      entity_id: owners.results?.[0].id,
    });
  });

  it('bounds bootstrap email-local-part fallback when the signed name claim is malformed', async () => {
    await testDatabase.prepare("UPDATE members SET status='disabled' WHERE id='owner-http'").run();

    const localPart = 'a'.repeat(100);
    const email = localPart + '@example.test';
    const token = await accessToken(email, { name: { unexpected: true } });
    const response = await apiRequest('/auth/bootstrap', {
      method: 'POST',
      token,
      body: {},
    });

    expect(response.status).toBe(201);
    const result = await response.json() as {
      member: { email: string; display_name: string; role: string };
    };
    expect(result.member).toMatchObject({
      email,
      display_name: 'a'.repeat(80),
      role: 'owner',
    });
    expect(result.member.display_name).toHaveLength(80);
  });

  it('never trusts forwarded email headers or bootstrap body fields without a signed Access JWT', async () => {
    await testDatabase.prepare("UPDATE members SET status='disabled' WHERE id='owner-http'").run();
    try {
      const response=await apiRequest('/auth/bootstrap',{
        method:'POST',
        body:{email:'forged-owner@test.invalid',name:'Forged Owner',role:'owner'},
        extraHeaders:{
          'cf-access-authenticated-user-email':'forged-owner@test.invalid',
          'x-authenticated-user-email':'forged-owner@test.invalid',
          'x-forwarded-email':'forged-owner@test.invalid',
        },
      });
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({error:'ACCESS_NOT_CONFIGURED'});
      const owner=await testDatabase.prepare(
        "SELECT id,role,status FROM members WHERE email='owner-http@test.invalid'",
      ).first<{id:string;role:string;status:string}>();
      expect(owner).toEqual({id:'owner-http',role:'owner',status:'disabled'});
      const forgedMember=await testDatabase.prepare(
        "SELECT COUNT(*) AS count FROM members WHERE email='forged-owner@test.invalid'",
      ).first<{count:number}>();
      expect(forgedMember?.count).toBe(0);
    } finally {
      await testDatabase.prepare("UPDATE members SET status='active' WHERE id='owner-http'").run();
    }
    const restoredOwner=await testDatabase.prepare(
      "SELECT status FROM members WHERE id='owner-http'",
    ).first<{status:string}>();
    expect(restoredOwner?.status).toBe('active');
  });

  it('rejects requests without Cloudflare Access identity and malformed JWTs', async () => {
    const missing = await apiRequest('/auth/me');
    expect(missing.status).toBe(401);
    expect(await missing.json()).toMatchObject({ error: 'ACCESS_NOT_CONFIGURED' });

    const malformed = await apiRequest('/auth/me', { token: 'not.a.valid-jwt' });
    expect(malformed.status).toBe(401);
    expect(await malformed.json()).toMatchObject({ error: 'ACCESS_NOT_CONFIGURED' });
  });

  it('rejects an otherwise valid Access JWT after its signature is modified', async () => {
    const validToken = await accessToken('owner-http@test.invalid');
    const [header, payload, signature] = validToken.split('.');
    const tamperedSignature = (signature.startsWith('A') ? 'B' : 'A') + signature.slice(1);
    const response = await apiRequest('/auth/me', { token: header + '.' + payload + '.' + tamperedSignature });
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: 'ACCESS_NOT_CONFIGURED' });
  });

  it('rejects a correctly signed Access identity that is not an active workspace member', async () => {
    const response = await apiRequest('/auth/me', { token: await accessToken('disabled-http@test.invalid') });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: 'MEMBER_NOT_AUTHORIZED' });
  });

  it('enforces owner-only team membership writes, normalizes email and audits member status changes', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const memberBody = {
      email: ' New.Teammate@Example.Test ',
      display_name: 'New Teammate',
      role: 'operator',
    };

    const adminCreate = await apiRequest('/team/members', {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body: memberBody,
    });
    expect(adminCreate.status).toBe(403);
    expect(await adminCreate.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const invalidRole = await apiRequest('/team/members', {
      method: 'POST',
      token: ownerToken,
      body: { ...memberBody, role: 'owner' },
    });
    expect(invalidRole.status).toBe(400);
    expect(await invalidRole.json()).toMatchObject({ error: 'INVALID_MEMBER_ROLE' });

    const createdResponse = await apiRequest('/team/members', {
      method: 'POST',
      token: ownerToken,
      body: memberBody,
    });
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json() as {
      member: { id: string; email: string; display_name: string; role: string; status: string };
    };
    expect(created.member).toMatchObject({
      email: 'new.teammate@example.test',
      display_name: 'New Teammate',
      role: 'operator',
      status: 'active',
    });

    const duplicate = await apiRequest('/team/members', {
      method: 'POST',
      token: ownerToken,
      body: { ...memberBody, email: 'NEW.TEAMMATE@example.test' },
    });
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ error: 'MEMBER_ALREADY_EXISTS' });

    const operatorList = await apiRequest('/team/members', {
      token: await accessToken('operator-http@test.invalid'),
    });
    expect(operatorList.status).toBe(403);
    expect(await operatorList.json()).toMatchObject({ error: 'FORBIDDEN' });

    const adminList = await apiRequest('/team/members', {
      token: await accessToken('admin-http@test.invalid'),
    });
    expect(adminList.status).toBe(200);
    const members = await adminList.json() as { members: Array<{ id: string; email: string }> };
    expect(members.members).toContainEqual(expect.objectContaining({
      id: created.member.id,
      email: 'new.teammate@example.test',
    }));

    const ownerProtected = await apiRequest('/team/members/owner-http', {
      method: 'PATCH',
      token: ownerToken,
      body: { status: 'disabled' },
    });
    expect(ownerProtected.status).toBe(400);
    expect(await ownerProtected.json()).toMatchObject({ error: 'OWNER_ROLE_PROTECTED' });

    const adminUpdate = await apiRequest('/team/members/' + created.member.id, {
      method: 'PATCH',
      token: await accessToken('admin-http@test.invalid'),
      body: { status: 'disabled' },
    });
    expect(adminUpdate.status).toBe(403);
    expect(await adminUpdate.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const disabled = await apiRequest('/team/members/' + created.member.id, {
      method: 'PATCH',
      token: ownerToken,
      body: { status: 'disabled' },
    });
    expect(disabled.status).toBe(200);
    const disabledLogin = await apiRequest('/auth/me', {
      token: await accessToken('new.teammate@example.test'),
    });
    expect(disabledLogin.status).toBe(403);
    expect(await disabledLogin.json()).toMatchObject({ error: 'MEMBER_NOT_AUTHORIZED' });

    const reenabled = await apiRequest('/team/members/' + created.member.id, {
      method: 'PATCH',
      token: ownerToken,
      body: { status: 'active', role: 'viewer' },
    });
    expect(reenabled.status).toBe(200);
    const viewerLogin = await apiRequest('/auth/me', {
      token: await accessToken('new.teammate@example.test'),
    });
    expect(viewerLogin.status).toBe(200);
    expect(await viewerLogin.json()).toMatchObject({
      member: { id: created.member.id, role: 'viewer', status: 'active' },
    });

    const db = testDatabase;
    const audits = await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE entity_type='member' AND entity_id=? AND action IN ('member_added','member_updated')",
    ).bind(created.member.id).first<{count:number}>();
    const row = await db.prepare('SELECT email,role,status FROM members WHERE id=?')
      .bind(created.member.id).first<{email:string;role:string;status:string}>();
    expect(row).toEqual({ email: 'new.teammate@example.test', role: 'viewer', status: 'active' });
    expect(audits?.count).toBe(3);
  });

  it('returns the authenticated workspace member for a valid signed Access JWT', async () => {
    const response = await apiRequest('/auth/me', { token: await accessToken('owner-http@test.invalid') });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      member: { id: 'owner-http', email: 'owner-http@test.invalid', role: 'owner', status: 'active' },
    });
  });

  it('serves ORBIT dependency diagnostics to Owner/Admin only without leaking task secrets or writing data', async () => {
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('orbit-dep-parent-http','agent-beacon','beacon_snapshot','failed',10,'{}','orbit-dep-parent-secret-key','2026-12-19T11:00:00.000Z',3)",
      ),
      testDatabase.prepare(
        "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts,claim_token,lease_until) VALUES ('orbit-dep-child-http','agent-orbit','orbit_queue_audit','queued',1,?,'orbit-dep-child-secret-key','2026-12-19T11:00:00.000Z',3,'opaque-orbit-claim-secret','2026-12-19T12:00:00.000Z')",
      ).bind(JSON.stringify({
        depends_on: ['orbit-dep-parent-http'],
        private_note: 'must-never-leave-the-database',
      })),
    ]);

    const before = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM agent_runs) AS runs,(SELECT COUNT(*) FROM audit_log) AS audits',
    ).first<{tasks:number;runs:number;audits:number}>();

    for (const role of ['operator', 'viewer']) {
      const denied = await apiRequest('/agents/orbit/report', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(denied.status, role).toBe(403);
      expect(await denied.json()).toMatchObject({ error: 'FORBIDDEN' });
    }

    for (const role of ['owner', 'admin']) {
      const response = await apiRequest('/agents/orbit/report', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(response.status, role).toBe(200);
      const body = await response.json() as {
        agent: string;
        mode: string;
        dependency_blocked: number;
        items: Array<{
          task_id: string;
          dependency_blockers: Array<{task_id:string;status:string;self_reference:boolean}>;
          attention_flags: string[];
        }>;
      };
      expect(body.agent).toBe('ORBIT');
      expect(body.mode).toBe('read_only');
      expect(body.dependency_blocked).toBeGreaterThanOrEqual(1);
      const child = body.items.find(item => item.task_id === 'orbit-dep-child-http');
      expect(child?.attention_flags).toContain('DEPENDENCY_BLOCKED');
      expect(child?.dependency_blockers).toEqual([
        {task_id:'orbit-dep-parent-http',status:'failed',self_reference:false},
      ]);
      const serialized = JSON.stringify(body);
      for (const secret of [
        'must-never-leave-the-database',
        'opaque-orbit-claim-secret',
        'orbit-dep-child-secret-key',
        'input_json',
        'idempotency_key',
        'claim_token',
        'lease_until',
      ]) expect(serialized).not.toContain(secret);
    }

    const after = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM agent_runs) AS runs,(SELECT COUNT(*) FROM audit_log) AS audits',
    ).first<{tasks:number;runs:number;audits:number}>();
    expect(after).toEqual(before);
    const child = await testDatabase.prepare(
      'SELECT status,attempts,claim_token,lease_until,input_json FROM tasks WHERE id=?',
    ).bind('orbit-dep-child-http').first<{
      status:string;attempts:number;claim_token:string|null;lease_until:string|null;input_json:string;
    }>();
    expect(child).toMatchObject({
      status:'queued',
      attempts:0,
      claim_token:'opaque-orbit-claim-secret',
      lease_until:'2026-12-19T12:00:00.000Z',
    });
    expect(child?.input_json).toContain('must-never-leave-the-database');
  });

  it('creates an owner-only ORBIT handoff proposal without enqueueing a task', async () => {
    await testDatabase.prepare(
      "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('orbit-parent-proposal-http','agent-orbit','orbit_queue_audit','succeeded',10,?,?,'2026-12-19T10:00:00.000Z',3)",
    ).bind(JSON.stringify({private_task_marker:'must-never-leave-task-input'}),'must-never-leave-task-idempotency').run();
    const before = await testDatabase.prepare('SELECT COUNT(*) AS total FROM tasks').first<{total:number}>();

    const adminDenied = await apiRequest('/tasks/orbit-parent-proposal-http/handoff-proposals', {
      method:'POST',token:await accessToken('admin-http@test.invalid'),body:{target_agent_id:'agent-scout'},
    });
    expect(adminDenied.status).toBe(403);
    expect(await adminDenied.json()).toMatchObject({error:'OWNER_REQUIRED'});

    const failedParent = await testDatabase.prepare(
      "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('orbit-parent-failed-http','agent-orbit','orbit_queue_audit','failed',10,'{}','orbit-parent-failed-key','2026-12-19T10:00:00.000Z',3)",
    ).run();
    expect(failedParent.meta.changes).toBe(1);
    const rejectedParent = await apiRequest('/tasks/orbit-parent-failed-http/handoff-proposals', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{target_agent_id:'agent-scout'},
    });
    expect(rejectedParent.status).toBe(409);
    expect(await rejectedParent.json()).toMatchObject({error:'PARENT_TASK_NOT_SUCCEEDED'});

    const response = await apiRequest('/tasks/orbit-parent-proposal-http/handoff-proposals', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{target_agent_id:'agent-scout'},
    });
    expect(response.status).toBe(201);
    const result = await response.json() as {success:boolean;duplicate:boolean;approval:{id:string;status:string;task_type:string}};
    expect(result).toMatchObject({success:true,duplicate:false,approval:{status:'pending',task_type:'scout_source_readiness_digest'}});

    const storedApproval = await testDatabase.prepare('SELECT draft_json FROM approvals WHERE id=?')
      .bind(result.approval.id).first<{draft_json:string}>();
    const privateDraft = JSON.parse(storedApproval!.draft_json) as Record<string,unknown>;
    privateDraft.private_payload_marker = 'must-never-leave-approval-draft';
    await testDatabase.prepare('UPDATE approvals SET draft_json=? WHERE id=?')
      .bind(JSON.stringify(privateDraft),result.approval.id).run();

    const ownerList = await apiRequest('/approvals?type=orbit_handoff', {
      token:await accessToken('owner-http@test.invalid'),
    });
    expect(ownerList.status).toBe(200);
    const ownerListBody = await ownerList.json() as {approvals:Array<{id:string;status:string;parent_task_id:string;target_agent_id:string}>};
    expect(ownerListBody.approvals).toContainEqual(expect.objectContaining({
      id:result.approval.id,status:'pending',parent_task_id:'orbit-parent-proposal-http',target_agent_id:'agent-scout',
    }));
    const ownerListJson = JSON.stringify(ownerListBody);
    expect(ownerListJson).not.toContain('must-never-leave');
    expect(ownerListJson).not.toMatch(/"(draft_json|input_json|idempotency_key|claim_token|lease_until)"/);
    const adminList = await apiRequest('/approvals?type=orbit_handoff', {
      token:await accessToken('admin-http@test.invalid'),
    });
    expect(adminList.status).toBe(200);
    const adminHandoffList = await adminList.json() as {approvals:Array<Record<string,unknown>>};
    const adminHandoffListJson = JSON.stringify(adminHandoffList);
    expect(adminHandoffListJson).not.toContain('must-never-leave');
    expect(adminHandoffListJson).not.toMatch(/"(draft_json|input_json|idempotency_key|claim_token|lease_until)"/);
    const operatorList = await apiRequest('/approvals?type=orbit_handoff', {
      token:await accessToken('operator-http@test.invalid'),
    });
    expect(operatorList.status).toBe(403);

    const duplicate = await apiRequest('/tasks/orbit-parent-proposal-http/handoff-proposals', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{target_agent_id:'agent-scout'},
    });
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toMatchObject({success:true,duplicate:true,approval:{id:result.approval.id,status:'pending'}});

    const after = await testDatabase.prepare('SELECT COUNT(*) AS total FROM tasks').first<{total:number}>();
    expect(after?.total).toBe((before?.total||0)+1);
    const approval = await testDatabase.prepare('SELECT task_id,approval_type,status,requested_by FROM approvals WHERE id=?')
      .bind(result.approval.id).first<{task_id:string;approval_type:string;status:string;requested_by:string}>();
    expect(approval).toEqual({
      task_id:'orbit-parent-proposal-http',approval_type:'orbit_handoff',status:'pending',requested_by:'owner-http',
    });
    const audit = await testDatabase.prepare("SELECT COUNT(*) AS total FROM audit_log WHERE action='orbit_handoff_proposed' AND entity_id=?")
      .bind(result.approval.id).first<{total:number}>();
    expect(audit?.total).toBe(1);
  });

  it('lets only Owner decide a handoff and queues one dependent task without running it', async () => {
    await testDatabase.prepare(
      "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('orbit-parent-approve-http','agent-orbit','orbit_queue_audit','succeeded',10,'{}','orbit-parent-approve-key','2026-12-19T10:00:00.000Z',3)",
    ).run();
    const proposalResponse = await apiRequest('/tasks/orbit-parent-approve-http/handoff-proposals', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{target_agent_id:'agent-scout'},
    });
    expect(proposalResponse.status).toBe(201);
    const proposal = await proposalResponse.json() as {approval:{id:string}};

    const adminDenied = await apiRequest('/approvals/'+proposal.approval.id+'/decision', {
      method:'POST',token:await accessToken('admin-http@test.invalid'),body:{decision:'approve'},
    });
    expect(adminDenied.status).toBe(403);
    expect(await adminDenied.json()).toMatchObject({error:'OWNER_REQUIRED'});

    const disabledTarget = await apiRequest('/approvals/'+proposal.approval.id+'/decision', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{decision:'approve'},
    });
    expect(disabledTarget.status).toBe(409);
    expect(await disabledTarget.json()).toMatchObject({error:'HANDOFF_TARGET_NOT_ENABLED'});
    const stillPending = await testDatabase.prepare('SELECT status FROM approvals WHERE id=?')
      .bind(proposal.approval.id).first<{status:string}>();
    expect(stillPending?.status).toBe('pending');

    await testDatabase.prepare("UPDATE agents SET enabled=1,status='dry_run' WHERE id='agent-scout'").run();
    const outboundOpen = await testDatabase.prepare(
      "UPDATE workspace_settings SET value_json='false' WHERE setting_key='outbound_globally_paused'",
    ).run();
    expect(outboundOpen.meta.changes).toBe(1);
    const outboundDenied = await apiRequest('/approvals/'+proposal.approval.id+'/decision', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{decision:'approve'},
    });
    expect(outboundDenied.status).toBe(409);
    expect(await outboundDenied.json()).toMatchObject({error:'OUTBOUND_MUST_REMAIN_PAUSED'});
    await testDatabase.prepare(
      "UPDATE workspace_settings SET value_json='true' WHERE setting_key='outbound_globally_paused'",
    ).run();

    const before = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM agent_runs) AS runs,(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{tasks:number;runs:number;messages:number}>();
    const approved = await apiRequest('/approvals/'+proposal.approval.id+'/decision', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{decision:'approve',reason:'Internal next-step handoff approved.'},
    });
    expect(approved.status).toBe(200);
    const approvedBody = await approved.json() as {success:boolean;status:string;duplicate:boolean;task:{id:string;status:string;task_type:string;agent_id:string}};
    expect(approvedBody).toMatchObject({
      success:true,status:'approved',duplicate:false,
      task:{status:'queued',task_type:'scout_source_readiness_digest',agent_id:'agent-scout'},
    });

    const repeated = await apiRequest('/approvals/'+proposal.approval.id+'/decision', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{decision:'approve'},
    });
    expect(repeated.status).toBe(409);
    expect(await repeated.json()).toMatchObject({error:'APPROVAL_ALREADY_DECIDED',status:'approved'});

    const child = await testDatabase.prepare(
      'SELECT agent_id,task_type,status,input_json,attempts,idempotency_key FROM tasks WHERE id=?',
    ).bind(approvedBody.task.id).first<{
      agent_id:string;task_type:string;status:string;input_json:string;attempts:number;idempotency_key:string;
    }>();
    expect(child).toMatchObject({
      agent_id:'agent-scout',task_type:'scout_source_readiness_digest',status:'queued',
      attempts:0,idempotency_key:'orbit-handoff:'+proposal.approval.id,
    });
    expect(JSON.parse(child!.input_json)).toEqual({
      source:'owner_approved_orbit_handoff',
      approval_id:proposal.approval.id,
      depends_on:['orbit-parent-approve-http'],
    });
    const parent = await testDatabase.prepare('SELECT status FROM tasks WHERE id=?')
      .bind('orbit-parent-approve-http').first<{status:string}>();
    expect(parent?.status).toBe('succeeded');
    const audit = await testDatabase.prepare("SELECT COUNT(*) AS total FROM audit_log WHERE action='orbit_handoff_approved' AND entity_id=?")
      .bind(proposal.approval.id).first<{total:number}>();
    expect(audit?.total).toBe(1);
    const after = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM agent_runs) AS runs,(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{tasks:number;runs:number;messages:number}>();
    expect(after).toEqual({tasks:(before?.tasks||0)+1,runs:before?.runs||0,messages:before?.messages||0});
  });

  it('serializes a concurrent ORBIT approve/reject race into exactly one terminal outcome', async () => {
    await testDatabase.prepare(
      "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('orbit-parent-approve-reject-race-http','agent-orbit','orbit_queue_audit','succeeded',10,'{}','orbit-parent-approve-reject-race-key','2026-12-19T10:00:00.000Z',3)",
    ).run();

    const ownerToken = await accessToken('owner-http@test.invalid');
    const proposal = await apiRequest('/tasks/orbit-parent-approve-reject-race-http/handoff-proposals', {
      method:'POST',token:ownerToken,body:{target_agent_id:'agent-scout'},
    });
    expect(proposal.status).toBe(201);
    const proposalBody = await proposal.json() as {approval:{id:string}};
    await testDatabase.prepare("UPDATE agents SET enabled=1,status='dry_run' WHERE id='agent-scout'").run();

    const decisionPath = '/approvals/'+proposalBody.approval.id+'/decision';
    const responses = await Promise.all([
      apiRequest(decisionPath, {method:'POST',token:ownerToken,body:{decision:'approve',reason:'Approve/reject race test.'}}),
      apiRequest(decisionPath, {method:'POST',token:ownerToken,body:{decision:'reject',reason:'Concurrent rejection test.'}}),
    ]);
    expect(responses.map((response) => response.status).sort((a,b) => a-b)).toEqual([200,409]);
    const bodies = await Promise.all(responses.map(async (response) => await response.json() as Record<string,unknown>));
    expect(bodies.some((body) => body.success===true)).toBe(true);

    const approval = await testDatabase.prepare('SELECT status,decided_by_member_id FROM approvals WHERE id=?')
      .bind(proposalBody.approval.id).first<{status:string;decided_by_member_id:string}>();
    expect(approval?.decided_by_member_id).toBe('owner-http');

    const child = await testDatabase.prepare(
      'SELECT id,status,agent_id,task_type FROM tasks WHERE idempotency_key=?',
    ).bind('orbit-handoff:'+proposalBody.approval.id).first<{id:string;status:string;agent_id:string;task_type:string}>();
    const audit = await testDatabase.prepare(
      "SELECT SUM(CASE WHEN action='orbit_handoff_approved' THEN 1 ELSE 0 END) AS approved,SUM(CASE WHEN action='orbit_handoff_rejected' THEN 1 ELSE 0 END) AS rejected FROM audit_log WHERE entity_id=? AND entity_type='approval'",
    ).bind(proposalBody.approval.id).first<{approved:number;rejected:number}>();

    if(approval?.status==='approved') {
      expect(child).toMatchObject({status:'queued',agent_id:'agent-scout',task_type:'scout_source_readiness_digest'});
      expect(audit).toEqual({approved:1,rejected:0});
    } else {
      expect(approval?.status).toBe('rejected');
      expect(child).toBeNull();
      expect(audit).toEqual({approved:0,rejected:1});
    }
    const effects = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM agent_runs) AS runs,(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{runs:number;messages:number}>();
    expect(effects).toEqual({runs:0,messages:0});
  });

  it('allows the Owner to reject a proposed handoff without creating a task', async () => {
    await testDatabase.prepare(
      "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('orbit-parent-reject-http','agent-orbit','orbit_queue_audit','succeeded',10,'{}','orbit-parent-reject-key','2026-12-19T10:00:00.000Z',3)",
    ).run();
    const proposal = await apiRequest('/tasks/orbit-parent-reject-http/handoff-proposals', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{target_agent_id:'agent-scout'},
    });
    const proposalBody = await proposal.json() as {approval:{id:string}};
    const before = await testDatabase.prepare('SELECT COUNT(*) AS total FROM tasks').first<{total:number}>();

    const rejected = await apiRequest('/approvals/'+proposalBody.approval.id+'/decision', {
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{decision:'reject',reason:'Not required for this workflow.'},
    });
    expect(rejected.status).toBe(200);
    expect(await rejected.json()).toMatchObject({success:true,status:'rejected'});
    const approval = await testDatabase.prepare('SELECT status,decision_reason,decided_by_member_id FROM approvals WHERE id=?')
      .bind(proposalBody.approval.id).first<{status:string;decision_reason:string;decided_by_member_id:string}>();
    expect(approval).toEqual({status:'rejected',decision_reason:'Not required for this workflow.',decided_by_member_id:'owner-http'});
    const after = await testDatabase.prepare('SELECT COUNT(*) AS total FROM tasks').first<{total:number}>();
    expect(after).toEqual(before);
    const audit = await testDatabase.prepare("SELECT COUNT(*) AS total FROM audit_log WHERE action='orbit_handoff_rejected' AND entity_id=?")
      .bind(proposalBody.approval.id).first<{total:number}>();
    expect(audit?.total).toBe(1);
  });

  it('serializes concurrent ORBIT handoff proposals and approvals into one dependent task', async () => {
    await testDatabase.prepare(
      "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('orbit-parent-concurrent-handoff-http','agent-orbit','orbit_queue_audit','succeeded',10,'{}','orbit-parent-concurrent-handoff-key','2026-12-19T10:00:00.000Z',3)",
    ).run();

    const ownerToken = await accessToken('owner-http@test.invalid');
    const proposalPath = '/tasks/orbit-parent-concurrent-handoff-http/handoff-proposals';
    const proposalResponses = await Promise.all([
      apiRequest(proposalPath, {method:'POST',token:ownerToken,body:{target_agent_id:'agent-scout'}}),
      apiRequest(proposalPath, {method:'POST',token:ownerToken,body:{target_agent_id:'agent-scout'}}),
    ]);
    expect(proposalResponses.map((response) => response.status).sort((a,b) => a-b)).toEqual([200,201]);

    const proposalBodies = await Promise.all(proposalResponses.map(async (response) =>
      await response.json() as {success:boolean;duplicate:boolean;approval:{id:string;status:string}},
    ));
    expect(proposalBodies.every((body) => body.success)).toBe(true);
    expect(proposalBodies[0].approval.id).toBe(proposalBodies[1].approval.id);
    expect(proposalBodies.filter((body) => !body.duplicate)).toHaveLength(1);
    const approvalId = proposalBodies[0].approval.id;

    const proposalRows = await testDatabase.prepare(
      "SELECT COUNT(*) AS total FROM approvals WHERE task_id='orbit-parent-concurrent-handoff-http' AND approval_type='orbit_handoff' AND json_extract(draft_json,'$.target_agent_id')='agent-scout'",
    ).first<{total:number}>();
    expect(proposalRows?.total).toBe(1);
    const proposalAudit = await testDatabase.prepare(
      "SELECT COUNT(*) AS total FROM audit_log WHERE action='orbit_handoff_proposed' AND entity_id=?",
    ).bind(approvalId).first<{total:number}>();
    expect(proposalAudit?.total).toBe(1);

    await testDatabase.prepare("UPDATE agents SET enabled=1,status='dry_run' WHERE id='agent-scout'").run();
    const decisionPath = '/approvals/'+approvalId+'/decision';
    const decisionResponses = await Promise.all([
      apiRequest(decisionPath, {method:'POST',token:ownerToken,body:{decision:'approve',reason:'Concurrency regression test.'}}),
      apiRequest(decisionPath, {method:'POST',token:ownerToken,body:{decision:'approve',reason:'Concurrency regression test.'}}),
    ]);
    const decisionBodies = await Promise.all(decisionResponses.map(async (response) =>
      await response.json() as {success?:boolean;status?:string;duplicate?:boolean;error?:string},
    ));
    expect(decisionResponses.some((response) => response.status===200)).toBe(true);
    for (let i=0;i<decisionResponses.length;i++) {
      if(decisionResponses[i].status===409) {
        expect(decisionBodies[i]).toMatchObject({error:'APPROVAL_ALREADY_DECIDED'});
      } else {
        expect(decisionResponses[i].status).toBe(200);
        expect(decisionBodies[i]).toMatchObject({success:true,status:'approved'});
      }
    }

    const approval = await testDatabase.prepare('SELECT status,decided_by_member_id FROM approvals WHERE id=?')
      .bind(approvalId).first<{status:string;decided_by_member_id:string}>();
    expect(approval).toEqual({status:'approved',decided_by_member_id:'owner-http'});

    const children = await testDatabase.prepare(
      'SELECT id,status,agent_id,task_type,idempotency_key,input_json FROM tasks WHERE idempotency_key=?',
    ).bind('orbit-handoff:'+approvalId).all<{
      id:string;status:string;agent_id:string;task_type:string;idempotency_key:string;input_json:string;
    }>();
    expect(children.results).toHaveLength(1);
    expect(children.results[0]).toMatchObject({
      status:'queued',agent_id:'agent-scout',task_type:'scout_source_readiness_digest',
      idempotency_key:'orbit-handoff:'+approvalId,
    });
    expect(JSON.parse(children.results[0].input_json)).toEqual({
      source:'owner_approved_orbit_handoff',approval_id:approvalId,depends_on:['orbit-parent-concurrent-handoff-http'],
    });

    const approvalAudit = await testDatabase.prepare(
      "SELECT COUNT(*) AS total FROM audit_log WHERE action='orbit_handoff_approved' AND entity_id=?",
    ).bind(approvalId).first<{total:number}>();
    expect(approvalAudit?.total).toBe(1);
    const sideEffects = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM agent_runs) AS runs,(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{runs:number;messages:number}>();
    expect(sideEffects).toEqual({runs:0,messages:0});
  });

  it('allows only Owner to cancel a queued task once and atomically clears its lease', async () => {
    await testDatabase.prepare(
      "INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,lease_until,claim_token) VALUES ('cancel-task-http','agent-scout','scout_source_readiness_digest','queued',10,'{}','cancel-task-http-idempotency',CURRENT_TIMESTAMP,'2026-12-19T06:30:00.000Z','claim-token-http')",
    ).run();

    const path = '/tasks/cancel-task-http/cancel';
    for (const role of ['admin', 'operator', 'viewer']) {
      const denied = await apiRequest(path, {
        method: 'POST',
        token: await accessToken(role + '-http@test.invalid'),
        body: {},
      });
      expect(denied.status, role).toBe(403);
      expect(await denied.json()).toMatchObject({ error: 'OWNER_REQUIRED' });
    }

    const ownerToken = await accessToken('owner-http@test.invalid');
    const cancelled = await apiRequest(path, {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(cancelled.status).toBe(200);
    expect(await cancelled.json()).toMatchObject({ success: true, status: 'cancelled' });

    const repeated = await apiRequest(path, {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(repeated.status).toBe(409);
    expect(await repeated.json()).toMatchObject({ error: 'TASK_NOT_QUEUED_OR_NOT_FOUND' });

    const db = testDatabase;
    const task = await db.prepare('SELECT status,claim_token,lease_until FROM tasks WHERE id=?')
      .bind('cancel-task-http').first<{status:string;claim_token:string|null;lease_until:string|null}>();
    const audit = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='task_cancelled' AND entity_id='cancel-task-http'")
      .first<{count:number}>();
    expect(task).toEqual({ status: 'cancelled', claim_token: null, lease_until: null });
    expect(audit?.count).toBe(1);
  });

  it('runs one bounded dry-run task and STOP ALL cancels it without outbound activity', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const runNowPath = '/agents/agent-scout/run-now';

    const disabledAttempt = await apiRequest(runNowPath, {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(disabledAttempt.status).toBe(409);
    expect(await disabledAttempt.json()).toMatchObject({ error: 'AGENT_NOT_ENABLED_FOR_DRY_RUN' });

    const adminEnable = await apiRequest('/agents/agent-scout', {
      method: 'PATCH',
      token: await accessToken('admin-http@test.invalid'),
      body: { enabled: true, timezone: 'Asia/Karachi', wake_time: '09:00' },
    });
    expect(adminEnable.status).toBe(403);
    expect(await adminEnable.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const enabled = await apiRequest('/agents/agent-scout', {
      method: 'PATCH',
      token: ownerToken,
      body: { enabled: true, timezone: 'Asia/Karachi', wake_time: '09:00' },
    });
    expect(enabled.status).toBe(200);
    expect(await enabled.json()).toMatchObject({
      success: true,
      enabled: true,
      status: 'dry_run',
      schedule: { mode: 'dry_run', wake_time: '09:00' },
    });

    const resumed = await apiRequest('/scheduler/resume', {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(resumed.status).toBe(200);
    expect(await resumed.json()).toMatchObject({
      success: true,
      globally_paused: false,
      agents_enabled: 1,
    });

    const status = await apiRequest('/scheduler/status', { token: ownerToken });
    expect(status.status).toBe(200);
    expect(await status.json()).toMatchObject({
      globally_paused: false,
      enabled_agents: 1,
      queued: 0,
      running: 0,
    });

    for (const role of ['admin', 'operator', 'viewer']) {
      const denied = await apiRequest(runNowPath, {
        method: 'POST',
        token: await accessToken(role + '-http@test.invalid'),
        body: {},
      });
      expect(denied.status, role).toBe(403);
      expect(await denied.json()).toMatchObject({ error: 'OWNER_REQUIRED' });
    }

    const queued = await apiRequest(runNowPath, {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(queued.status).toBe(201);
    const queuedBody = await queued.json() as { task: { id: string; status: string; run_after: string }; note: string };
    expect(queuedBody.task).toMatchObject({
      status: 'queued',
      run_after: expect.any(String),
    });
    expect(queuedBody.note).toContain('does not fetch websites or APIs');

    const operatorTasks = await apiRequest('/tasks', { token: await accessToken('operator-http@test.invalid') });
    expect(operatorTasks.status).toBe(403);
    expect(await operatorTasks.json()).toMatchObject({ error: 'FORBIDDEN' });

    const adminTasks = await apiRequest('/tasks', { token: await accessToken('admin-http@test.invalid') });
    expect(adminTasks.status).toBe(200);
    const adminTaskBody = await adminTasks.json() as { tasks: Array<{ id: string; status: string; task_type: string }> };
    expect(adminTaskBody.tasks).toContainEqual(expect.objectContaining({
      id: queuedBody.task.id,
      status: 'queued',
      task_type: 'scout_source_readiness_digest',
    }));

    const stopped = await apiRequest('/scheduler/stop-all', {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(stopped.status).toBe(200);
    expect(await stopped.json()).toMatchObject({ success: true, globally_paused: true, agents_enabled: 0 });

    const db = testDatabase;
    const task = await db.prepare('SELECT status,claim_token,lease_until FROM tasks WHERE id=?')
      .bind(queuedBody.task.id).first<{status:string;claim_token:string|null;lease_until:string|null}>();
    const agent = await db.prepare("SELECT enabled,status FROM agents WHERE id='agent-scout'")
      .first<{enabled:number;status:string}>();
    const globalPause = await db.prepare("SELECT value_json FROM workspace_settings WHERE setting_key='agents_globally_paused'")
      .first<{value_json:string}>();
    const outboundPause = await db.prepare("SELECT value_json FROM workspace_settings WHERE setting_key='outbound_globally_paused'")
      .first<{value_json:string}>();
    const runs = await db.prepare('SELECT COUNT(*) AS count FROM agent_runs WHERE task_id=?')
      .bind(queuedBody.task.id).first<{count:number}>();
    const queueAudits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='agent_task_queued' AND entity_id='agent-scout'")
      .first<{count:number}>();
    const stopAudits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='scheduler_stop_all'")
      .first<{count:number}>();

    expect(task).toEqual({ status: 'cancelled', claim_token: null, lease_until: null });
    expect(agent).toEqual({ enabled: 0, status: 'paused' });
    expect(globalPause?.value_json).toBe('true');
    expect(outboundPause?.value_json).toBe('true');
    expect(runs?.count).toBe(0);
    expect(queueAudits?.count).toBe(1);
    expect(stopAudits?.count).toBe(1);
  });


  it('keeps STOP ALL cancellation when an in-flight scheduled handler reaches completion', async () => {
    const db=testDatabase;
    const ownerToken=await accessToken('owner-http@test.invalid');
    await db.batch([
      db.prepare("UPDATE workspace_settings SET value_json='false' WHERE setting_key='agents_globally_paused'"),
      db.prepare("UPDATE agents SET enabled=1,status='dry_run',schedule_json='{}' WHERE id='agent-beacon'"),
      db.prepare("INSERT INTO tasks(id,agent_id,task_type,status,priority,input_json,idempotency_key,run_after,max_attempts) VALUES ('stop-all-race-http','agent-beacon','beacon_snapshot','queued',1,'{}','stop-all-race-http-idempotency','2026-12-19T11:00:00.000Z',3)"),
    ]);

    const env=await worker.getEnv();
    let scheduledWork:Promise<unknown>|undefined;
    let stopAllStatus:number|undefined;
    let observedRunningState=false;
    await salesWorker.scheduled(
      {scheduledTime:Date.parse('2026-12-19T12:00:00.000Z'),cron:'*/15 * * * *'},
      {
        ...env,
        DB:instrumentD1Batch(env.DB,{
          beforeBatch:async batchNumber=>{
            if(batchNumber!==1) return;
            const runningTask=await db.prepare(
              "SELECT status,claim_token,lease_until FROM tasks WHERE id='stop-all-race-http'",
            ).first<{status:string;claim_token:string|null;lease_until:string|null}>();
            const runningRecord=await db.prepare(
              "SELECT status FROM agent_runs WHERE task_id='stop-all-race-http'",
            ).first<{status:string}>();
            observedRunningState=runningTask?.status==='running' && !!runningTask.claim_token &&
              !!runningTask.lease_until && runningRecord?.status==='running';
            const stopped=await apiRequest('/scheduler/stop-all',{
              method:'POST',
              token:ownerToken,
              body:{},
            });
            stopAllStatus=stopped.status;
            expect(await stopped.json()).toMatchObject({
              success:true,
              globally_paused:true,
              agents_enabled:0,
            });
          },
        }),
      } as Parameters<typeof salesWorker.scheduled>[1],
      {
        waitUntil(promise:Promise<unknown>){
          scheduledWork=Promise.resolve(promise);
        },
      } as unknown as ExecutionContext,
    );
    if(!scheduledWork) throw new Error('The Worker did not register its scheduled execution.');
    await scheduledWork;

    expect(observedRunningState).toBe(true);
    expect(stopAllStatus).toBe(200);
    const finalTask=await db.prepare(
      "SELECT status,claim_token,lease_until,output_json FROM tasks WHERE id='stop-all-race-http'",
    ).first<{status:string;claim_token:string|null;lease_until:string|null;output_json:string|null}>();
    const finalRun=await db.prepare(
      "SELECT status,error_code,summary,finished_at FROM agent_runs WHERE task_id='stop-all-race-http'",
    ).first<{status:string;error_code:string|null;summary:string;finished_at:string|null}>();
    const agent=await db.prepare(
      "SELECT enabled,status FROM agents WHERE id='agent-beacon'",
    ).first<{enabled:number;status:string}>();
    const pause=await db.prepare(
      "SELECT value_json FROM workspace_settings WHERE setting_key='agents_globally_paused'",
    ).first<{value_json:string}>();
    const audits=await db.prepare(
      "SELECT COUNT(*) AS total FROM audit_log WHERE action='scheduler_stop_all'",
    ).first<{total:number}>();

    expect(finalTask).toEqual({
      status:'cancelled',
      claim_token:null,
      lease_until:null,
      output_json:null,
    });
    expect(finalRun).toMatchObject({
      status:'cancelled',
      error_code:'STOP_ALL',
      summary:'Cancelled by STOP ALL.',
      finished_at:expect.any(String),
    });
    expect(agent).toEqual({enabled:0,status:'paused'});
    expect(pause?.value_json).toBe('true');
    expect(audits?.total).toBe(1);
  });

  it('keeps agents and outbound paused when the owner resumes the internal scheduler', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const viewerStatus = await apiRequest('/scheduler/status', {
      token: await accessToken('viewer-http@test.invalid'),
    });
    expect(viewerStatus.status).toBe(403);
    expect(await viewerStatus.json()).toMatchObject({ error: 'FORBIDDEN' });

    const initialStatus = await apiRequest('/scheduler/status', { token: ownerToken });
    expect(initialStatus.status).toBe(200);
    expect(await initialStatus.json()).toMatchObject({
      globally_paused: true,
      enabled_agents: 0,
      queued: 0,
      running: 0,
      mode: 'internal_only',
    });

    const pausedRunAttempt = await apiRequest('/agents/agent-scout/run-now', {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(pausedRunAttempt.status).toBe(409);
    expect(await pausedRunAttempt.json()).toMatchObject({ error: 'AGENT_NOT_ENABLED_FOR_DRY_RUN' });

    const resumed = await apiRequest('/scheduler/resume', {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(resumed.status).toBe(200);
    expect(await resumed.json()).toMatchObject({
      success: true,
      globally_paused: false,
      agents_enabled: 0,
    });

    const afterResume = await apiRequest('/scheduler/status', { token: ownerToken });
    expect(afterResume.status).toBe(200);
    expect(await afterResume.json()).toMatchObject({
      globally_paused: false,
      enabled_agents: 0,
      queued: 0,
      running: 0,
      mode: 'internal_only',
    });

    const stillDisabledRunAttempt = await apiRequest('/agents/agent-scout/run-now', {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(stillDisabledRunAttempt.status).toBe(409);
    expect(await stillDisabledRunAttempt.json()).toMatchObject({ error: 'AGENT_NOT_ENABLED_FOR_DRY_RUN' });

    const stopped = await apiRequest('/scheduler/stop-all', {
      method: 'POST',
      token: ownerToken,
      body: {},
    });
    expect(stopped.status).toBe(200);
    expect(await stopped.json()).toMatchObject({ success: true, globally_paused: true, agents_enabled: 0 });

    const db = testDatabase;
    const outboundPause = await db.prepare("SELECT value_json FROM workspace_settings WHERE setting_key='outbound_globally_paused'")
      .first<{value_json:string}>();
    const taskCount = await db.prepare('SELECT COUNT(*) AS count FROM tasks').first<{count:number}>();
    const runCount = await db.prepare('SELECT COUNT(*) AS count FROM agent_runs').first<{count:number}>();
    const resumeAudits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='scheduler_resumed'")
      .first<{count:number}>();
    const stopAudits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='scheduler_stop_all'")
      .first<{count:number}>();

    expect(outboundPause?.value_json).toBe('true');
    expect(taskCount?.count).toBe(0);
    expect(runCount?.count).toBe(0);
    expect(resumeAudits?.count).toBe(1);
    expect(stopAudits?.count).toBe(1);
  });

  it('keeps health public while reporting actual local D1 readiness', async () => {
    const response = await apiRequest('/health');
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    const csp = response.headers.get('content-security-policy') || '';
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("connect-src 'self'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(await response.json()).toMatchObject({
      database: 'ready',
      outbound: 'paused',
      agents: 'disabled',
    });

    const db = testDatabase;
    await db.prepare("UPDATE workspace_settings SET value_json='false' WHERE setting_key='outbound_globally_paused'").run();
    const unpausedResponse = await apiRequest('/health');
    expect(unpausedResponse.status).toBe(200);
    expect(await unpausedResponse.json()).toMatchObject({ database: 'ready', outbound: 'unpaused' });

    await db.prepare("DELETE FROM workspace_settings WHERE setting_key='outbound_globally_paused'").run();
    const missingSettingResponse = await apiRequest('/health');
    expect(missingSettingResponse.status).toBe(200);
    expect(await missingSettingResponse.json()).toMatchObject({ database: 'ready', outbound: 'unknown' });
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

    const oversizedBody = { payload: 'x'.repeat(66_000) };
    const contentLength = new TextEncoder().encode(JSON.stringify(oversizedBody)).byteLength.toString();
    const oversized = await apiRequest('/crm/businesses/business-http/deals', {
      method: 'POST',
      token,
      body: oversizedBody,
      contentLength,
    });
    expect(oversized.status).toBe(413);
    expect(await oversized.json()).toMatchObject({ error: 'REQUEST_TOO_LARGE' });

    const db = testDatabase;
    const deals = await db.prepare("SELECT COUNT(*) AS count FROM deals WHERE business_id='business-http'").first<{count:number}>();
    const events = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='customer_acceptance_recorded'").first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='deal_acceptance_recorded'").first<{count:number}>();
    expect(deals?.count).toBe(0);
    expect(events?.count).toBe(0);
    expect(audits?.count).toBe(0);
  });

  it('blocks every non-owner workspace role from accepting a customer proposal', async () => {
    for (const role of ['admin', 'operator', 'viewer']) {
      const response = await acceptProposal(await accessToken(role + '-http@test.invalid'));
      expect(response.status, role).toBe(403);
      expect(await response.json()).toMatchObject({ error: 'OWNER_REQUIRED' });
    }

    const db = testDatabase;
    const deals = await db.prepare("SELECT COUNT(*) AS count FROM deals WHERE proposal_id='proposal-http'").first<{count:number}>();
    const events = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='customer_acceptance_recorded'").first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='deal_acceptance_recorded'").first<{count:number}>();
    expect(deals?.count).toBe(0);
    expect(events?.count).toBe(0);
    expect(audits?.count).toBe(0);
  });

  it('rejects an owner acceptance without the explicit written-acceptance attestation and writes nothing', async () => {
    const response = await apiRequest('/crm/businesses/business-http/deals', {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        proposal_id: 'proposal-http',
        customer_acceptance_ref: 'customer-email-acceptance-reference-http',
        owner_confirmed_written_acceptance: false,
      },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: 'OWNER_WRITTEN_ACCEPTANCE_ATTESTATION_REQUIRED' });

    const db = testDatabase;
    const deals = await db.prepare("SELECT COUNT(*) AS count FROM deals WHERE proposal_id='proposal-http'").first<{count:number}>();
    const events = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='customer_acceptance_recorded'").first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='deal_acceptance_recorded'").first<{count:number}>();
    expect(deals?.count).toBe(0);
    expect(events?.count).toBe(0);
    expect(audits?.count).toBe(0);
  });

  it('creates and approves only an internal proposal tied to customer request, verified agency identity and active package', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const draftBody = {
      discovery_record_id: 'discovery-http',
      service_package_id: 'package-http',
      proposal_title: 'Restaurant website and digital menu',
      valid_until: '2027-01-05',
      payment_terms: '50% at project kickoff and 50% before final handover.',
      tax_treatment_note: 'Tax treatment is pending professional classification review before issue.',
      scope_items: ['Responsive website', 'Mobile digital menu'],
      exclusions: ['Online payment gateway', 'POS integration'],
      assumptions: ['Customer supplies approved menu copy and photographs'],
    };

    const adminAttempt = await apiRequest('/proposals', {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body: draftBody,
    });
    expect(adminAttempt.status).toBe(403);
    expect(await adminAttempt.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const database = testDatabase;
    await database.prepare('UPDATE agency_profile SET identity_verified=0 WHERE id=1').run();
    const unverifiedAgencyAttempt = await apiRequest('/proposals', {
      method: 'POST',
      token: ownerToken,
      body: draftBody,
    });
    expect(unverifiedAgencyAttempt.status).toBe(409);
    expect(await unverifiedAgencyAttempt.json()).toMatchObject({ error: 'AGENCY_IDENTITY_OWNER_ATTESTATION_REQUIRED' });
    await database.prepare('UPDATE agency_profile SET identity_verified=1 WHERE id=1').run();

    const expiredDraft = await apiRequest('/proposals', {
      method: 'POST',
      token: ownerToken,
      body: { ...draftBody, valid_until: '2000-01-01' },
    });
    expect(expiredDraft.status).toBe(400);
    expect(await expiredDraft.json()).toMatchObject({ error: 'PROPOSAL_EXPIRY_IN_PAST' });
    const noExpiredDraft = await database.prepare(
      "SELECT COUNT(*) AS count FROM proposals WHERE discovery_record_id='discovery-http'",
    ).first<{count:number}>();
    expect(noExpiredDraft?.count).toBe(0);

    const [created, competingCreate] = await Promise.all([
      apiRequest('/proposals', { method: 'POST', token: ownerToken, body: draftBody }),
      apiRequest('/proposals', { method: 'POST', token: ownerToken, body: draftBody }),
    ]);
    expect([created.status, competingCreate.status].sort()).toEqual([201, 409]);
    const successfulCreate = created.status === 201 ? created : competingCreate;
    const createdBody = await successfulCreate.json() as { id: string; status: string; internal_only: boolean; message_sent: boolean; customer_notified: boolean };
    expect(createdBody).toMatchObject({
      status: 'draft',
      internal_only: true,
      message_sent: false,
      customer_notified: false,
    });

    const duplicate = await apiRequest('/proposals', { method: 'POST', token: ownerToken, body: draftBody });
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ error: 'PROPOSAL_ALREADY_EXISTS_FOR_DISCOVERY' });

    const approvePath = '/proposals/' + createdBody.id + '/approve';
    const adminApproval = await apiRequest(approvePath, {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body: {
        approval_note: 'Reviewed scope, exclusions, capacity and payment terms.',
        tax_treatment_note: 'SRB written classification advice reviewed on 2026-12-18; treatment recorded for exact scope and supply period.',
        tax_evidence_ref: 'https://www.srb.gos.pk/srb/acts-rules-amendments/',
        tax_evidence_reviewed: true,
      },
    });
    expect(adminApproval.status).toBe(403);
    expect(await adminApproval.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const incompleteTaxReview = await apiRequest(approvePath, {
      method: 'POST',
      token: ownerToken,
      body: {
        approval_note: 'Reviewed scope, exclusions, capacity and payment terms.',
        tax_treatment_note: 'Tax treatment pending SRB classification.',
        tax_evidence_ref: '',
        tax_evidence_reviewed: false,
      },
    });
    expect(incompleteTaxReview.status).toBe(409);
    expect(await incompleteTaxReview.json()).toMatchObject({ error: 'TAX_EVIDENCE_REVIEW_REQUIRED' });

    const approvalBody = {
      approval_note: 'Reviewed scope, exclusions, capacity and payment terms.',
      tax_treatment_note: 'SRB written classification advice reviewed on 2026-12-18; treatment recorded for the exact listed service scope and supply period.',
      tax_evidence_ref: 'https://www.srb.gos.pk/srb/acts-rules-amendments/',
      tax_evidence_reviewed: true,
    };
    const [approved, competingApproval] = await Promise.all([
      apiRequest(approvePath, { method: 'POST', token: ownerToken, body: approvalBody }),
      apiRequest(approvePath, { method: 'POST', token: ownerToken, body: approvalBody }),
    ]);
    expect([approved.status, competingApproval.status].sort()).toEqual([200, 409]);
    const successfulApproval = approved.status === 200 ? approved : competingApproval;
    expect(await successfulApproval.json()).toMatchObject({
      success: true,
      status: 'approved',
      internal_only: true,
      message_sent: false,
      customer_notified: false,
    });
    const rejectedApproval = approved.status === 409 ? approved : competingApproval;
    expect(['PROPOSAL_NOT_DRAFT', 'PROPOSAL_APPROVAL_RACE']).toContain(
      (await rejectedApproval.json() as { error: string }).error,
    );

    const adminProposalList = await apiRequest('/proposals', {
      token: await accessToken('admin-http@test.invalid'),
    });
    expect(adminProposalList.status).toBe(200);
    const adminListBody = await adminProposalList.json() as { proposals: Array<{ id: string; status: string; internal_only: number }> };
    expect(adminListBody.proposals).toContainEqual(expect.objectContaining({
      id: createdBody.id,
      status: 'approved',
      internal_only: 1,
    }));

    const viewerProposalList = await apiRequest('/proposals', {
      token: await accessToken('viewer-http@test.invalid'),
    });
    expect(viewerProposalList.status).toBe(403);
    expect(await viewerProposalList.json()).toMatchObject({ error: 'FORBIDDEN' });

    const db = testDatabase;
    const proposal = await db.prepare('SELECT status,total_minor,currency,internal_only,approved_by_member_id,tax_evidence_ref FROM proposals WHERE id=?')
      .bind(createdBody.id).first<{status:string;total_minor:number;currency:string;internal_only:number;approved_by_member_id:string;tax_evidence_ref:string}>();
    const drafts = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='proposal_draft_created'")
      .first<{count:number}>();
    const approvals = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='proposal_approved_internally'")
      .first<{count:number}>();
    const draftAudits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='proposal_draft_created'")
      .first<{count:number}>();
    const approvalAudits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='proposal_approved_internally'")
      .first<{count:number}>();

    expect(proposal).toMatchObject({
      status: 'approved',
      total_minor: 4500000,
      currency: 'PKR',
      internal_only: 1,
      approved_by_member_id: 'owner-http',
      tax_evidence_ref: 'https://www.srb.gos.pk/srb/acts-rules-amendments/',
    });
    expect(drafts?.count).toBe(1);
    expect(approvals?.count).toBe(1);
    expect(draftAudits?.count).toBe(1);
    expect(approvalAudits?.count).toBe(1);
  });

  it('creates manual CRM businesses with optional website, duplicate protection, role gates and atomic audit', async () => {
    const path = '/crm/businesses';
    const createdResponse = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: {
        name: 'Brandwala Manual Intake Test',
        industry: 'Digital Services',
        city: 'Karachi',
        website_url: '',
      },
    });
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json() as {
      id: string;
      name: string;
      website_url: string | null;
      pipeline_stage: string;
      priority: string;
    };
    expect(created).toMatchObject({
      name: 'Brandwala Manual Intake Test',
      website_url: null,
      pipeline_stage: 'new',
      priority: 'low',
    });

    const db = testDatabase;
    const business = await db.prepare(
      'SELECT name,normalized_name,domain,website_url,industry,city,country_code,pipeline_stage,priority FROM businesses WHERE id=?',
    ).bind(created.id).first<{
      name:string;normalized_name:string;domain:string|null;website_url:string|null;
      industry:string;city:string;country_code:string;pipeline_stage:string;priority:string;
    }>();
    expect(business).toEqual({
      name: 'Brandwala Manual Intake Test',
      normalized_name: 'brandwala manual intake test',
      domain: null,
      website_url: null,
      industry: 'Digital Services',
      city: 'Karachi',
      country_code: 'PK',
      pipeline_stage: 'new',
      priority: 'low',
    });

    const event = await db.prepare(
      "SELECT actor_id,payload_json FROM lead_events WHERE business_id=? AND event_type='created'",
    ).bind(created.id).first<{actor_id:string;payload_json:string}>();
    expect(event?.actor_id).toBe('operator-http');
    expect(JSON.parse(event?.payload_json || '{}')).toEqual({source:'manual'});

    const audit = await db.prepare(
      "SELECT actor_member_id,action,entity_type,entity_id FROM audit_log WHERE entity_id=? AND action='business_created'",
    ).bind(created.id).first<{actor_member_id:string;action:string;entity_type:string;entity_id:string}>();
    expect(audit).toEqual({
      actor_member_id: 'operator-http',
      action: 'business_created',
      entity_type: 'business',
      entity_id: created.id,
    });

    const duplicate = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body: {
        name: 'BRANDWALA MANUAL INTAKE TEST',
        industry: 'Digital Services',
        city: 'Karachi',
        website_url: '',
      },
    });
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({
      error: 'POSSIBLE_DUPLICATE',
      existing_id: created.id,
    });

    const invalidWebsite = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        name: 'Invalid Website Candidate',
        industry: 'Digital Services',
        city: 'Karachi',
        website_url: 'javascript:alert(1)',
      },
    });
    expect(invalidWebsite.status).toBe(400);
    expect(await invalidWebsite.json()).toMatchObject({error:'INVALID_WEBSITE_URL'});

    const oversizedName = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { name: 'N'.repeat(121), industry: 'Digital Services', city: 'Karachi' },
    });
    expect(oversizedName.status).toBe(400);
    expect(await oversizedName.json()).toMatchObject({error:'BUSINESS_NAME_AND_INDUSTRY_REQUIRED'});

    const oversizedIndustry = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { name: 'Oversized Industry Candidate', industry: 'I'.repeat(81), city: 'Karachi' },
    });
    expect(oversizedIndustry.status).toBe(400);
    expect(await oversizedIndustry.json()).toMatchObject({error:'BUSINESS_NAME_AND_INDUSTRY_REQUIRED'});

    const oversizedCity = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { name: 'Oversized City Candidate', industry: 'Digital Services', city: 'C'.repeat(101) },
    });
    expect(oversizedCity.status).toBe(400);
    expect(await oversizedCity.json()).toMatchObject({error:'INVALID_CITY'});

    const oversizedWebsite = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { name: 'Oversized Website Candidate', industry: 'Digital Services', city: 'Karachi', website_url: 'x'.repeat(501) },
    });
    expect(oversizedWebsite.status).toBe(400);
    expect(await oversizedWebsite.json()).toMatchObject({error:'INVALID_WEBSITE_URL'});

    const optionalCity = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { name: 'Optional Location Intake Test', industry: 'Digital Services', city: null, website_url: null },
    });
    expect(optionalCity.status).toBe(201);
    const optionalCityBody = await optionalCity.json() as {id:string;website_url:string|null};
    expect(optionalCityBody.website_url).toBeNull();
    const optionalCityRow = await db.prepare('SELECT city,website_url FROM businesses WHERE id=?')
      .bind(optionalCityBody.id).first<{city:string|null;website_url:string|null}>();
    expect(optionalCityRow).toEqual({city:null,website_url:null});

    const viewerAttempt = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('viewer-http@test.invalid'),
      body: {name:'Viewer Must Not Create',industry:'Digital Services',city:'Karachi'},
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({error:'FORBIDDEN'});

    const createdCount = await db.prepare(
      "SELECT COUNT(*) AS count FROM businesses WHERE normalized_name='brandwala manual intake test'",
    ).first<{count:number}>();
    const auditCount = await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='business_created' AND entity_id=?",
    ).bind(created.id).first<{count:number}>();
    const eventCount = await db.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='created' AND business_id=?",
    ).bind(created.id).first<{count:number}>();
    const contactCount = await db.prepare('SELECT COUNT(*) AS count FROM contacts WHERE business_id=?')
      .bind(created.id).first<{count:number}>();
    const taskCount = await db.prepare('SELECT COUNT(*) AS count FROM tasks')
      .first<{count:number}>();

    expect(createdCount?.count).toBe(1);
    expect(auditCount?.count).toBe(1);
    expect(eventCount?.count).toBe(1);
    expect(contactCount?.count).toBe(0);
    expect(taskCount?.count).toBe(0);
  });

  it('updates CRM business details with an atomic audit and rejects invalid or unauthorized edits', async () => {
    const operatorToken = await accessToken('operator-http@test.invalid');
    const updated = await apiRequest('/crm/businesses/business-http', {
      method: 'PATCH',
      token: operatorToken,
      body: {
        name: 'HTTP Test Hospitality',
        industry: 'Hospitality',
        city: 'Lahore',
        priority: 'high',
        pipeline_stage: 'qualified',
      },
    });
    expect(updated.status).toBe(200);
    expect(await updated.json()).toMatchObject({ success: true });

    const db = testDatabase;
    const business = await db.prepare(
      'SELECT name,normalized_name,industry,city,country_code,pipeline_stage,priority FROM businesses WHERE id=?',
    ).bind('business-http').first<{
      name:string;normalized_name:string;industry:string;city:string;country_code:string;pipeline_stage:string;priority:string;
    }>();
    expect(business).toEqual({
      name: 'HTTP Test Hospitality',
      normalized_name: 'http test hospitality',
      industry: 'Hospitality',
      city: 'Lahore',
      country_code: 'PK',
      pipeline_stage: 'qualified',
      priority: 'high',
    });

    const stageEvents = await db.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='stage_changed' AND business_id='business-http'",
    ).first<{count:number}>();
    const audits = await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='business_updated' AND entity_id='business-http'",
    ).first<{count:number}>();
    const event = await db.prepare(
      "SELECT payload_json FROM lead_events WHERE event_type='stage_changed' AND business_id='business-http'",
    ).first<{payload_json:string}>();
    expect(stageEvents?.count).toBe(1);
    expect(audits?.count).toBe(1);
    expect(JSON.parse(event!.payload_json)).toMatchObject({ from: 'new', to: 'qualified' });

    const viewerAttempt = await apiRequest('/crm/businesses/business-http', {
      method: 'PATCH',
      token: await accessToken('viewer-http@test.invalid'),
      body: { city: 'Karachi' },
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({ error: 'FORBIDDEN' });

    const invalidAttempt = await apiRequest('/crm/businesses/business-http', {
      method: 'PATCH',
      token: operatorToken,
      body: { priority: 'urgent' },
    });
    expect(invalidAttempt.status).toBe(400);
    expect(await invalidAttempt.json()).toMatchObject({ error: 'INVALID_PRIORITY' });

    const unchanged = await db.prepare('SELECT city,priority,pipeline_stage FROM businesses WHERE id=?')
      .bind('business-http').first<{city:string;priority:string;pipeline_stage:string}>();
    expect(unchanged).toEqual({ city: 'Lahore', priority: 'high', pipeline_stage: 'qualified' });
    const finalAudits = await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='business_updated' AND entity_id='business-http'",
    ).first<{count:number}>();
    expect(finalAudits?.count).toBe(1);
  });

  it('surfaces a stale pipeline compare-and-set conflict without recording an event or audit', async () => {
    await testDatabase.prepare(
      "CREATE TRIGGER simulate_stale_pipeline_compare_and_set BEFORE UPDATE OF pipeline_stage ON businesses WHEN OLD.id='business-http' BEGIN SELECT RAISE(IGNORE); END",
    ).run();

    const response = await apiRequest('/crm/businesses/business-http', {
      method: 'PATCH',
      token: await accessToken('owner-http@test.invalid'),
      body: { pipeline_stage: 'qualified' },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: 'PIPELINE_STAGE_CONFLICT' });

    const db = testDatabase;
    const business = await db.prepare('SELECT pipeline_stage FROM businesses WHERE id=?')
      .bind('business-http').first<{pipeline_stage:string}>();
    const events = await db.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='stage_changed' AND business_id='business-http'",
    ).first<{count:number}>();
    const audits = await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='business_updated' AND entity_id='business-http'",
    ).first<{count:number}>();
    expect(business?.pipeline_stage).toBe('new');
    expect(events?.count).toBe(0);
    expect(audits?.count).toBe(0);
  });

  it('blocks business profile edits that collide with another domain or normalized name/city identity', async () => {
    await testDatabase.prepare(
      "INSERT INTO businesses(id,name,normalized_name,domain,website_url,industry,city,country_code,pipeline_stage,priority) VALUES ('business-duplicate-http','Duplicate Business','duplicate business','duplicate.example.test','https://duplicate.example.test','services','Karachi','PK','new','low')",
    ).run();

    const ownerToken = await accessToken('owner-http@test.invalid');
    const duplicateDomain = await apiRequest('/crm/businesses/business-http', {
      method: 'PATCH',
      token: ownerToken,
      body: { website_url: 'https://duplicate.example.test' },
    });
    expect(duplicateDomain.status).toBe(409);
    expect(await duplicateDomain.json()).toMatchObject({ error: 'POSSIBLE_DUPLICATE' });

    const duplicateNameAndCity = await apiRequest('/crm/businesses/business-http', {
      method: 'PATCH',
      token: ownerToken,
      body: { name: 'Duplicate Business', city: 'Karachi' },
    });
    expect(duplicateNameAndCity.status).toBe(409);
    expect(await duplicateNameAndCity.json()).toMatchObject({ error: 'POSSIBLE_DUPLICATE' });

    const unchanged = await testDatabase.prepare(
      'SELECT name,normalized_name,domain,website_url,city FROM businesses WHERE id=?',
    ).bind('business-http').first<{
      name:string;normalized_name:string;domain:string|null;website_url:string|null;city:string|null;
    }>();
    expect(unchanged).toEqual({
      name: 'HTTP Test Business',
      normalized_name: 'http test business',
      domain: null,
      website_url: null,
      city: null,
    });
    const audits = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='business_updated' AND entity_id='business-http'",
    ).first<{count:number}>();
    const events = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE business_id='business-http'",
    ).first<{count:number}>();
    expect(audits?.count).toBe(0);
    expect(events?.count).toBe(0);
  });

  it('serializes duplicate contact creation by email or phone and writes one event/audit only', async () => {
    const path = '/crm/businesses/business-http/contacts';
    const ownerToken = await accessToken('owner-http@test.invalid');
    const body = {
      display_name: 'Duplicate-Protected Contact',
      role_title: 'Owner',
      business_email: 'Same.Contact@example.test',
      business_phone: '+923001112233',
      public_source_url: 'https://business.example.test/team',
    };
    const [first, second] = await Promise.all([
      apiRequest(path, { method: 'POST', token: ownerToken, body }),
      apiRequest(path, { method: 'POST', token: ownerToken, body }),
    ]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);
    const rejected = first.status === 409 ? first : second;
    expect(await rejected.json()).toMatchObject({ error: 'CONTACT_ALREADY_EXISTS' });
    const created = await (first.status === 201 ? first : second).json() as {id:string;business_id:string;contact_permission:string};
    expect(created).toMatchObject({ business_id: 'business-http', contact_permission: 'unknown' });

    const repeatedEmail = await apiRequest(path, {
      method: 'POST', token: ownerToken,
      body: { ...body, business_email: 'SAME.CONTACT@EXAMPLE.TEST', business_phone: null },
    });
    expect(repeatedEmail.status).toBe(409);
    expect(await repeatedEmail.json()).toMatchObject({ error: 'CONTACT_ALREADY_EXISTS' });

    const repeatedPhone = await apiRequest(path, {
      method: 'POST', token: ownerToken,
      body: { ...body, business_email: 'another-contact@example.test' },
    });
    expect(repeatedPhone.status).toBe(409);
    expect(await repeatedPhone.json()).toMatchObject({ error: 'CONTACT_ALREADY_EXISTS' });

    const db = testDatabase;
    const contacts = await db.prepare(
      "SELECT COUNT(*) AS count FROM contacts WHERE business_id='business-http' AND lower(business_email)=lower(?)",
    ).bind(body.business_email).first<{count:number}>();
    const permissions = await db.prepare(
      'SELECT COUNT(*) AS count FROM contact_permissions WHERE contact_id=?',
    ).bind(created.id).first<{count:number}>();
    const events = await db.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='contact_added' AND business_id='business-http'",
    ).first<{count:number}>();
    const audits = await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='contact_added' AND entity_id=?",
    ).bind(created.id).first<{count:number}>();
    const duplicateAudits = await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='contact_added' AND entity_id != ? AND metadata_json LIKE '%business-http%'",
    ).bind(created.id).first<{count:number}>();
    expect(contacts?.count).toBe(1);
    expect(permissions?.count).toBe(0);
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
    expect(duplicateAudits?.count).toBe(0);
  });

  it('treats blank optional contact channels as absent so distinct phone-only and email-only contacts can be added', async () => {
    const token = await accessToken('owner-http@test.invalid');
    const path = '/crm/businesses/business-http/contacts';
    const submissions = [
      { display_name: 'Phone Contact One', business_email: '', business_phone: '+923001112235' },
      { display_name: 'Phone Contact Two', business_email: '', business_phone: '+923001112236' },
      { display_name: 'Email Contact One', business_email: 'first-only@example.test', business_phone: '' },
      { display_name: 'Email Contact Two', business_email: 'second-only@example.test', business_phone: '' },
    ];
    const responses = [];
    for (const body of submissions) {
      responses.push(await apiRequest(path, { method: 'POST', token, body }));
    }
    expect(responses.map(response => response.status)).toEqual([201,201,201,201]);

    const db = testDatabase;
    const records = await db.prepare(
      "SELECT display_name,business_email,business_phone FROM contacts WHERE business_id='business-http' AND display_name LIKE '%Contact %' ORDER BY display_name",
    ).all<{display_name:string;business_email:string|null;business_phone:string|null}>();
    expect(records.results).toHaveLength(4);
    expect(records.results).toContainEqual({
      display_name: 'Phone Contact One', business_email: null, business_phone: '+923001112235',
    });
    expect(records.results).toContainEqual({
      display_name: 'Phone Contact Two', business_email: null, business_phone: '+923001112236',
    });
    expect(records.results).toContainEqual({
      display_name: 'Email Contact One', business_email: 'first-only@example.test', business_phone: null,
    });
    expect(records.results).toContainEqual({
      display_name: 'Email Contact Two', business_email: 'second-only@example.test', business_phone: null,
    });

    const events = await db.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='contact_added' AND business_id='business-http'",
    ).first<{count:number}>();
    const audits = await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='contact_added' AND metadata_json LIKE '%business-http%'",
    ).first<{count:number}>();
    const permissions = await db.prepare(
      "SELECT COUNT(*) AS count FROM contact_permissions WHERE contact_id IN (SELECT id FROM contacts WHERE business_id='business-http' AND display_name LIKE '%Contact %')",
    ).first<{count:number}>();
    expect(events?.count).toBe(4);
    expect(audits?.count).toBe(4);
    expect(permissions?.count).toBe(0);
  });

  it('prevents manual Proposal and Won stage changes without their evidence-backed workflows', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const proposalAttempt = await apiRequest('/crm/businesses/business-http', {
      method: 'PATCH',
      token: ownerToken,
      body: { pipeline_stage: 'proposal' },
    });
    expect(proposalAttempt.status).toBe(409);
    expect(await proposalAttempt.json()).toMatchObject({ error: 'CUSTOMER_ACCEPTANCE_REQUIRED' });

    const wonAttempt = await apiRequest('/crm/businesses/business-http', {
      method: 'PATCH',
      token: ownerToken,
      body: { pipeline_stage: 'won' },
    });
    expect(wonAttempt.status).toBe(409);
    expect(await wonAttempt.json()).toMatchObject({ error: 'PAYMENT_VERIFICATION_REQUIRED' });

    const db = testDatabase;
    const business = await db.prepare("SELECT pipeline_stage FROM businesses WHERE id='business-http'")
      .first<{pipeline_stage:string}>();
    const stageEvents = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='stage_changed'")
      .first<{count:number}>();
    const businessAudits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='business_updated' AND entity_id='business-http'")
      .first<{count:number}>();
    expect(business?.pipeline_stage).toBe('new');
    expect(stageEvents?.count).toBe(0);
    expect(businessAudits?.count).toBe(0);
  });

  it('imports only owner/admin-provided businesses with duplicate/invalid provenance and no implied consent', async () => {
    const body = {
      file_name: 'karachi-restaurants-dec-2026.csv',
      source_description: 'Owner-reviewed sample import for HTTP integration testing',
      rows: [
        {
          name: 'Cafe South',
          industry: 'Restaurant',
          city: 'Karachi',
          country_code: 'PK',
          website_url: 'https://cafe-south.example.test',
          business_email: 'hello@cafe-south.example.test',
          business_phone: '+922112345678',
          source_url: 'https://cafe-south.example.test/contact',
        },
        {
          name: 'Duplicate Domain Row',
          industry: 'Restaurant',
          city: 'Lahore',
          country_code: 'PK',
          website_url: 'https://cafe-south.example.test',
        },
        {
          name: '',
          industry: 'Restaurant',
          website_url: 'https://invalid-row.example.test',
        },
        {
          name: 'Credential URL Row',
          industry: 'Restaurant',
          city: 'Karachi',
          website_url: 'https://credential-url.example.test',
          source_url: 'https://source-user:secret@credential-url.example.test/contact',
        },
        {
          name: 'Tea House',
          industry: 'Cafe',
          city: 'Karachi',
          website_url: 'https://tea-house.example.test',
        },
      ],
    };

    const viewerAttempt = await apiRequest('/crm/import/manual', {
      method: 'POST',
      token: await accessToken('viewer-http@test.invalid'),
      body,
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({ error: 'FORBIDDEN' });

    const imported = await apiRequest('/crm/import/manual', {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body,
    });
    expect(imported.status).toBe(201);
    const result = await imported.json() as {
      id: string;
      total_rows: number;
      created_count: number;
      duplicate_count: number;
      invalid_count: number;
      note: string;
    };
    expect(result).toMatchObject({
      total_rows: 5,
      created_count: 2,
      duplicate_count: 1,
      invalid_count: 2,
    });
    expect(result.note).toContain('No message was sent; contact permissions remain unknown.');

    const viewerImportList = await apiRequest('/crm/imports', {
      token: await accessToken('viewer-http@test.invalid'),
    });
    expect(viewerImportList.status).toBe(403);
    expect(await viewerImportList.json()).toMatchObject({ error: 'FORBIDDEN' });

    const ownerImportList = await apiRequest('/crm/imports', {
      token: await accessToken('owner-http@test.invalid'),
    });
    expect(ownerImportList.status).toBe(200);
    const importListBody = await ownerImportList.json() as { imports: Array<{ id: string; created_rows: number; duplicate_rows: number; invalid_rows: number }> };
    expect(importListBody.imports).toContainEqual(expect.objectContaining({
      id: result.id,
      created_rows: 2,
      duplicate_rows: 1,
      invalid_rows: 2,
    }));

    const tooManyRows = await apiRequest('/crm/import/manual', {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        file_name: 'too-many.csv',
        rows: Array.from({ length: 16 }, (_, index) => ({
          name: 'Imported Business ' + index,
          industry: 'Restaurant',
        })),
      },
    });
    expect(tooManyRows.status).toBe(400);
    expect(await tooManyRows.json()).toMatchObject({ error: 'CSV_ROWS_MUST_BE_BETWEEN_1_AND_15' });

    const db = testDatabase;
    const batch = await db.prepare('SELECT file_name,source_description,total_rows,created_rows,duplicate_rows,invalid_rows,imported_by_member_id FROM lead_import_batches WHERE id=?')
      .bind(result.id).first<{file_name:string;source_description:string;total_rows:number;created_rows:number;duplicate_rows:number;invalid_rows:number;imported_by_member_id:string}>();
    const businesses = await db.prepare('SELECT name,import_batch_id FROM businesses WHERE import_batch_id=? ORDER BY name')
      .bind(result.id).all<{name:string;import_batch_id:string}>();
    const contacts = await db.prepare('SELECT business_email,business_phone,public_source_url FROM contacts WHERE business_id IN (SELECT id FROM businesses WHERE import_batch_id=?)')
      .bind(result.id).all<{business_email:string|null;business_phone:string|null;public_source_url:string|null}>();
    const sources = await db.prepare("SELECT source_url,status,collection_method FROM sources WHERE business_id IN (SELECT id FROM businesses WHERE import_batch_id=?)")
      .bind(result.id).all<{source_url:string;status:string;collection_method:string}>();
    const permissionRows = await db.prepare('SELECT COUNT(*) AS count FROM contact_permissions WHERE contact_id IN (SELECT c.id FROM contacts c JOIN businesses b ON b.id=c.business_id WHERE b.import_batch_id=?)')
      .bind(result.id).first<{count:number}>();
    const importEvents = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='imported' AND json_extract(payload_json,'$.import_batch_id')=?")
      .bind(result.id).first<{count:number}>();
    const audit = await db.prepare("SELECT action,metadata_json FROM audit_log WHERE action='business_csv_imported' AND entity_id=?")
      .bind(result.id).first<{action:string;metadata_json:string}>();
    const tasks = await db.prepare('SELECT COUNT(*) AS count FROM tasks').first<{count:number}>();

    expect(batch).toMatchObject({
      file_name: 'karachi-restaurants-dec-2026.csv',
      source_description: body.source_description,
      total_rows: 5,
      created_rows: 2,
      duplicate_rows: 1,
      invalid_rows: 2,
      imported_by_member_id: 'admin-http',
    });
    expect((businesses.results || []).map(row => row.name)).toEqual(['Cafe South','Tea House']);
    expect((businesses.results || []).every(row => row.import_batch_id === result.id)).toBe(true);
    expect(contacts.results).toContainEqual(expect.objectContaining({
      business_email: 'hello@cafe-south.example.test',
      business_phone: '+922112345678',
      public_source_url: 'https://cafe-south.example.test/contact',
    }));
    expect((sources.results || []).length).toBe(2);
    expect((sources.results || []).every(row => row.status === 'unverified' && row.collection_method === 'manual_import')).toBe(true);
    expect(permissionRows?.count).toBe(0);
    expect(importEvents?.count).toBe(2);
    expect(audit?.action).toBe('business_csv_imported');
    expect(JSON.parse(audit?.metadata_json || '{}')).toMatchObject({
      total_rows: 5,
      created_rows: 2,
      duplicate_rows: 1,
      invalid_rows: 2,
    });
    expect(tasks?.count).toBe(0);
  });

  it('creates the first agency profile from an empty row without inventing legal identity', async () => {
    await testDatabase.prepare('DELETE FROM agency_profile WHERE id=1').run();
    const ownerToken=await accessToken('owner-http@test.invalid');

    const initialRead=await apiRequest('/agency/profile',{token:ownerToken});
    expect(initialRead.status).toBe(200);
    expect(await initialRead.json()).toMatchObject({profile:null});

    const saved=await apiRequest('/agency/profile',{
      method:'PATCH',
      token:ownerToken,
      body:{
        display_name:'Brandwala Digital Studio',
        legal_name:'',
        website_url:'',
        business_email:'brandwaladigitalstudio@gmail.com',
        business_phone:'',
      },
    });
    expect(saved.status).toBe(200);
    const savedBody=await saved.json() as {profile:{
      display_name:string;legal_name:string|null;website_url:string|null;
      business_email:string|null;business_phone:string|null;country_code:string;
      timezone:string;identity_verified:number;
    }};
    expect(savedBody.profile).toMatchObject({
      display_name:'Brandwala Digital Studio',
      legal_name:null,
      website_url:null,
      business_email:'brandwaladigitalstudio@gmail.com',
      business_phone:null,
      country_code:'PK',
      timezone:'Asia/Karachi',
      identity_verified:0,
    });

    const prematureAttestation=await apiRequest('/agency/profile/verify',{
      method:'POST',
      token:ownerToken,
      body:{
        evidence_ref:'https://example.com/official-registration-record',
        legal_name_matches_document:true,
        owner_authorized_to_attest:true,
      },
    });
    expect(prematureAttestation.status).toBe(409);
    expect(await prematureAttestation.json()).toMatchObject({error:'AGENCY_LEGAL_NAME_REQUIRED'});

    const audit=await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='agency_profile_updated' AND entity_id='1'",
    ).first<{count:number}>();
    expect(audit?.count).toBe(1);
  });

  it('keeps agency profile owner-only and invalidates prior identity attestation after edits', async () => {
    const before = await testDatabase.prepare('SELECT identity_verified FROM agency_profile WHERE id=1')
      .first<{identity_verified:number}>();
    expect(before?.identity_verified).toBe(1);

    const payload = {
      display_name: 'Updated Sales HQ Studio',
      legal_name: 'Sales HQ Test Agency (Updated)',
      website_url: 'https://sales-hq.example.test',
      business_email: 'CONTACT@SALES-HQ.EXAMPLE.TEST',
      business_phone: '+923001234567',
    };

    const adminRead = await apiRequest('/agency/profile', {
      token: await accessToken('admin-http@test.invalid'),
    });
    expect(adminRead.status).toBe(403);
    expect(await adminRead.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const adminUpdate = await apiRequest('/agency/profile', {
      method: 'PATCH',
      token: await accessToken('admin-http@test.invalid'),
      body: payload,
    });
    expect(adminUpdate.status).toBe(403);
    expect(await adminUpdate.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const invalidWebsite = await apiRequest('/agency/profile', {
      method: 'PATCH',
      token: await accessToken('owner-http@test.invalid'),
      body: { ...payload, website_url: 'https://user:password@sales-hq.example.test' },
    });
    expect(invalidWebsite.status).toBe(400);
    expect(await invalidWebsite.json()).toMatchObject({ error: 'INVALID_WEBSITE_URL' });
    const unchangedAfterInvalid = await testDatabase.prepare('SELECT identity_verified,legal_name FROM agency_profile WHERE id=1')
      .first<{identity_verified:number;legal_name:string}>();
    expect(unchangedAfterInvalid).toEqual({ identity_verified: 1, legal_name: 'Sales HQ Test Agency' });

    const ownerUpdate = await apiRequest('/agency/profile', {
      method: 'PATCH',
      token: await accessToken('owner-http@test.invalid'),
      body: payload,
    });
    expect(ownerUpdate.status).toBe(200);
    const response = await ownerUpdate.json() as {
      profile: {
        display_name: string;
        legal_name: string;
        website_url: string;
        business_email: string;
        business_phone: string;
        country_code: string;
        timezone: string;
        identity_verified: number;
      };
      note: string;
    };
    expect(response.profile).toMatchObject({
      display_name: 'Updated Sales HQ Studio',
      legal_name: 'Sales HQ Test Agency (Updated)',
      website_url: 'https://sales-hq.example.test',
      business_email: 'contact@sales-hq.example.test',
      business_phone: '+923001234567',
      country_code: 'PK',
      timezone: 'Asia/Karachi',
      identity_verified: 0,
    });
    expect(response.note).toContain('remains unverified');

    const verificationGate = await apiRequest('/proposals', {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: {},
    });
    expect(verificationGate.status).toBe(409);
    expect(await verificationGate.json()).toMatchObject({
      error: 'AGENCY_IDENTITY_OWNER_ATTESTATION_REQUIRED',
    });
    const audit = await testDatabase.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='agency_profile_updated'")
      .first<{count:number}>();
    expect(audit?.count).toBe(1);
  });

  it('records agency identity only after owner HTTPS evidence attestation and audits it once', async () => {
    await testDatabase.prepare("UPDATE agency_profile SET identity_verified=0,legal_name='Sales HQ Test Agency' WHERE id=1").run();

    const path = '/agency/profile/verify';
    const payload = {
      evidence_ref: 'https://www.srb.gos.pk/srb/acts-rules-amendments/',
      legal_name_matches_document: true,
      owner_authorized_to_attest: true,
    };

    const adminAttempt = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body: payload,
    });
    expect(adminAttempt.status).toBe(403);
    expect(await adminAttempt.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const noEvidence = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: { legal_name_matches_document: true, owner_authorized_to_attest: true },
    });
    expect(noEvidence.status).toBe(400);
    expect(await noEvidence.json()).toMatchObject({ error: 'AGENCY_IDENTITY_EVIDENCE_REQUIRED' });

    const missingConfirmation = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: { ...payload, legal_name_matches_document: false },
    });
    expect(missingConfirmation.status).toBe(400);
    expect(await missingConfirmation.json()).toMatchObject({ error: 'AGENCY_IDENTITY_EVIDENCE_REQUIRED' });

    const verified = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: payload,
    });
    expect(verified.status).toBe(200);
    const response = await verified.json() as {
      profile: { legal_name: string; identity_verified: number };
      note: string;
    };
    expect(response.profile).toMatchObject({
      legal_name: 'Sales HQ Test Agency',
      identity_verified: 1,
    });
    expect(response.note).toContain('not third-party certification');

    const duplicate = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: payload,
    });
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ error: 'AGENCY_IDENTITY_ALREADY_ATTESTED' });

    const db = testDatabase;
    const evidence = await db.prepare("SELECT identity_verified,legal_name FROM agency_profile WHERE id=1")
      .first<{identity_verified:number;legal_name:string}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='agency_identity_owner_attested'")
      .first<{count:number}>();
    const audit = await db.prepare("SELECT metadata_json FROM audit_log WHERE action='agency_identity_owner_attested'")
      .first<{metadata_json:string}>();

    expect(evidence).toEqual({ identity_verified: 1, legal_name: 'Sales HQ Test Agency' });
    expect(audits?.count).toBe(1);
    expect(JSON.parse(audit?.metadata_json || '{}')).toMatchObject({
      evidence_ref: payload.evidence_ref,
      legal_name_matches_document: true,
      owner_authorized_to_attest: true,
      verification_level: 'owner_attested_only',
    });
  });

  it('enforces owner approval for service and package activation with role-filtered catalog visibility', async () => {
    const adminToken = await accessToken('admin-http@test.invalid');
    const ownerToken = await accessToken('owner-http@test.invalid');
    const operatorToken = await accessToken('operator-http@test.invalid');
    const viewerToken = await accessToken('viewer-http@test.invalid');

    const operatorCreate = await apiRequest('/services', {
      method: 'POST',
      token: operatorToken,
      body: { name: 'Operator Service', category: 'web' },
    });
    expect(operatorCreate.status).toBe(403);
    expect(await operatorCreate.json()).toMatchObject({ error: 'FORBIDDEN' });

    const invalidPriceType = await apiRequest('/services', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Invalid Price Type Service',
        slug: 'invalid-price-type-service',
        category: 'web',
        price_min: '100000',
      },
    });
    expect(invalidPriceType.status).toBe(400);
    expect(await invalidPriceType.json()).toMatchObject({ error: 'INVALID_PRICE' });

    const unsafeServicePrice = await apiRequest('/services', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Unsafe Integer Service',
        slug: 'unsafe-integer-service',
        category: 'web',
        price_min: Number.MAX_SAFE_INTEGER + 1,
      },
    });
    expect(unsafeServicePrice.status).toBe(400);
    expect(await unsafeServicePrice.json()).toMatchObject({ error: 'INVALID_PRICE' });
    const unsafeServicePriceCount = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM services WHERE slug='unsafe-integer-service'",
    ).first<{count:number}>();
    expect(unsafeServicePriceCount?.count).toBe(0);

    const invalidServiceCurrency = await apiRequest('/services', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Invalid Currency Service',
        slug: 'invalid-currency-service',
        category: 'web',
        currency: 'EUR',
      },
    });
    expect(invalidServiceCurrency.status).toBe(400);
    expect(await invalidServiceCurrency.json()).toMatchObject({ error: 'INVALID_CURRENCY' });

    const invalidPriceRange = await apiRequest('/services', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Invalid Price Range Service',
        slug: 'invalid-price-range-service',
        category: 'web',
        price_min: 250000,
        price_max: 100000,
      },
    });
    expect(invalidPriceRange.status).toBe(400);
    expect(await invalidPriceRange.json()).toMatchObject({ error: 'INVALID_PRICE_RANGE' });
    const invalidServiceCount = await testDatabase.prepare("SELECT COUNT(*) AS count FROM services WHERE slug='invalid-price-range-service'")
      .first<{count:number}>();
    expect(invalidServiceCount?.count).toBe(0);

    const createdServiceResponse = await apiRequest('/services', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Integration QA Service',
        slug: 'integration-qa-service',
        category: 'web',
        description: 'Draft service used by Worker HTTP integration tests.',
        currency: 'PKR',
        price_min: 100000,
        price_max: 250000,
      },
    });
    expect(createdServiceResponse.status).toBe(201);
    const createdService = await createdServiceResponse.json() as { id: string; status: string };
    expect(createdService.status).toBe('draft');

    const duplicateSlug = await apiRequest('/services', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Duplicate Integration QA Service',
        slug: 'integration-qa-service',
        category: 'web',
      },
    });
    expect(duplicateSlug.status).toBe(409);
    expect(await duplicateSlug.json()).toMatchObject({ error: 'SERVICE_SLUG_ALREADY_EXISTS' });

    const invalidPriceEdit = await apiRequest('/services/' + createdService.id, {
      method: 'PATCH',
      token: ownerToken,
      body: { price_min: 300000, price_max: 250000 },
    });
    expect(invalidPriceEdit.status).toBe(400);
    expect(await invalidPriceEdit.json()).toMatchObject({ error: 'INVALID_PRICE_RANGE' });
    const unchangedRange = await testDatabase.prepare('SELECT price_min,price_max FROM services WHERE id=?')
      .bind(createdService.id).first<{price_min:number;price_max:number}>();
    expect(unchangedRange).toEqual({ price_min: 100000, price_max: 250000 });

    const unsafeServicePriceEdit = await apiRequest('/services/' + createdService.id, {
      method: 'PATCH',
      token: ownerToken,
      body: { price_max: Number.MAX_SAFE_INTEGER + 1 },
    });
    expect(unsafeServicePriceEdit.status).toBe(400);
    expect(await unsafeServicePriceEdit.json()).toMatchObject({ error: 'INVALID_PRICE' });
    const unchangedUnsafeRange = await testDatabase.prepare('SELECT price_min,price_max FROM services WHERE id=?')
      .bind(createdService.id).first<{price_min:number;price_max:number}>();
    expect(unchangedUnsafeRange).toEqual({ price_min: 100000, price_max: 250000 });

    const adminActivation = await apiRequest('/services/' + createdService.id, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'active' },
    });
    expect(adminActivation.status).toBe(403);
    expect(await adminActivation.json()).toMatchObject({ error: 'OWNER_APPROVAL_REQUIRED' });

    const operatorServicesBefore = await apiRequest('/services', { token: operatorToken });
    expect(operatorServicesBefore.status).toBe(200);
    const operatorCatalogBefore = await operatorServicesBefore.json() as { services: Array<{ id: string }> };
    expect(operatorCatalogBefore.services).not.toContainEqual(expect.objectContaining({ id: createdService.id }));

    const ownerActivation = await apiRequest('/services/' + createdService.id, {
      method: 'PATCH',
      token: ownerToken,
      body: { status: 'active' },
    });
    expect(ownerActivation.status).toBe(200);
    expect(await ownerActivation.json()).toMatchObject({ success: true });

    const adminEditActiveService = await apiRequest('/services/' + createdService.id, {
      method: 'PATCH',
      token: adminToken,
      body: { description: 'Attempted edit of active service.' },
    });
    expect(adminEditActiveService.status).toBe(403);
    expect(await adminEditActiveService.json()).toMatchObject({ error: 'ACTIVE_SERVICE_OWNER_ONLY' });

    const activeServiceOperatorView = await apiRequest('/services', { token: operatorToken });
    expect(activeServiceOperatorView.status).toBe(200);
    const visibleServices = await activeServiceOperatorView.json() as { services: Array<{ id: string; status: string }> };
    expect(visibleServices.services).toContainEqual(expect.objectContaining({
      id: createdService.id,
      status: 'active',
    }));

    const invalidPackageScope = await apiRequest('/services/' + createdService.id + '/packages', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Invalid Scope Package',
        price_minor: 100000,
        scope: ['Valid item', 17],
      },
    });
    expect(invalidPackageScope.status).toBe(400);
    expect(await invalidPackageScope.json()).toMatchObject({ error: 'INVALID_PACKAGE_SCOPE' });

    const invalidPackageDelivery = await apiRequest('/services/' + createdService.id + '/packages', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Invalid Delivery Package',
        price_minor: 100000,
        delivery_days_min: 'seven',
        delivery_days_max: 12,
      },
    });
    expect(invalidPackageDelivery.status).toBe(400);
    expect(await invalidPackageDelivery.json()).toMatchObject({ error: 'INVALID_DELIVERY_WINDOW' });

    const unsafePackageDelivery = await apiRequest('/services/' + createdService.id + '/packages', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Unsafe Delivery Package',
        price_minor: 100000,
        delivery_days_min: Number.MAX_SAFE_INTEGER + 1,
      },
    });
    expect(unsafePackageDelivery.status).toBe(400);
    expect(await unsafePackageDelivery.json()).toMatchObject({ error: 'INVALID_DELIVERY_WINDOW' });

    const invalidPackageCurrency = await apiRequest('/services/' + createdService.id + '/packages', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Invalid Currency Package',
        price_minor: 100000,
        currency: 'EUR',
      },
    });
    expect(invalidPackageCurrency.status).toBe(400);
    expect(await invalidPackageCurrency.json()).toMatchObject({ error: 'INVALID_PACKAGE_CURRENCY' });

    const invalidPackageCount = await testDatabase.prepare('SELECT COUNT(*) AS count FROM service_packages WHERE service_id=?')
      .bind(createdService.id).first<{count:number}>();
    expect(invalidPackageCount?.count).toBe(0);

    const packageCreate = await apiRequest('/services/' + createdService.id + '/packages', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Integration Starter Package',
        description: 'Draft package requiring Owner activation.',
        scope: ['Responsive landing page', 'Contact form'],
        price_minor: 125000,
        currency: 'PKR',
        delivery_days_min: 7,
        delivery_days_max: 12,
      },
    });
    expect(packageCreate.status).toBe(201);
    const createdPackage = await packageCreate.json() as { id: string; status: string };
    expect(createdPackage.status).toBe('draft');

    const adminPackages = await apiRequest('/services/' + createdService.id + '/packages', {
      token: adminToken,
    });
    expect(adminPackages.status).toBe(200);
    const adminPackageList = await adminPackages.json() as { packages: Array<{ id: string; status: string }> };
    expect(adminPackageList.packages).toContainEqual(expect.objectContaining({
      id: createdPackage.id,
      status: 'draft',
    }));

    const adminPackageActivation = await apiRequest('/service-packages/' + createdPackage.id, {
      method: 'PATCH',
      token: adminToken,
      body: { status: 'active' },
    });
    expect(adminPackageActivation.status).toBe(403);
    expect(await adminPackageActivation.json()).toMatchObject({ error: 'OWNER_APPROVAL_REQUIRED' });

    const ownerPackageActivation = await apiRequest('/service-packages/' + createdPackage.id, {
      method: 'PATCH',
      token: ownerToken,
      body: { status: 'active' },
    });
    expect(ownerPackageActivation.status).toBe(200);
    expect(await ownerPackageActivation.json()).toMatchObject({ success: true });

    const operatorPackages = await apiRequest('/services/' + createdService.id + '/packages', {
      token: operatorToken,
    });
    expect(operatorPackages.status).toBe(200);
    const operatorPackageList = await operatorPackages.json() as { packages: Array<{ id: string; status: string }> };
    expect(operatorPackageList.packages).toContainEqual(expect.objectContaining({
      id: createdPackage.id,
      status: 'active',
    }));

    await testDatabase.prepare(
      "INSERT INTO services(id,name,slug,category,status) VALUES ('service-draft-http','Draft Visibility Service','draft-visibility-service','web','draft')",
    ).run();
    const viewerDraftServicePackages = await apiRequest('/services/service-draft-http/packages', {
      token: viewerToken,
    });
    expect(viewerDraftServicePackages.status).toBe(200);
    expect(await viewerDraftServicePackages.json()).toMatchObject({ packages: [] });

    const db = testDatabase;
    const service = await db.prepare('SELECT status,price_min,price_max FROM services WHERE id=?')
      .bind(createdService.id).first<{status:string;price_min:number;price_max:number}>();
    const pkg = await db.prepare('SELECT status,price_minor,delivery_days_min,delivery_days_max FROM service_packages WHERE id=?')
      .bind(createdPackage.id).first<{status:string;price_minor:number;delivery_days_min:number;delivery_days_max:number}>();
    const audits = await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE entity_id IN (?,?) AND action IN ('service_created','service_updated','service_package_created','service_package_updated')",
    ).bind(createdService.id,createdPackage.id).first<{count:number}>();
    expect(service).toEqual({ status: 'active', price_min: 100000, price_max: 250000 });
    expect(pkg).toEqual({ status: 'active', price_minor: 125000, delivery_days_min: 7, delivery_days_max: 12 });
    expect(audits?.count).toBe(4);
  });

  it('requires owner review and documented HTTPS terms before source automation is enabled', async () => {
    const manualBody = {
      name: 'Manual Public Directory',
      base_url: 'https://directory.example.test/listings/',
      source_type: 'directory',
      access_method: 'manual_research',
      rate_limit_per_minute: 1,
      daily_limit: 20,
    };

    const adminCreate = await apiRequest('/compliance/sources', {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body: manualBody,
    });
    expect(adminCreate.status).toBe(403);
    expect(await adminCreate.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const createdManual = await apiRequest('/compliance/sources', {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: manualBody,
    });
    expect(createdManual.status).toBe(201);
    const manual = await createdManual.json() as { id: string; status: string; automation_allowed: boolean };
    expect(manual).toMatchObject({ status: 'under_review', automation_allowed: false });

    const manualAutomationAttempt = await apiRequest('/compliance/sources/' + manual.id, {
      method: 'PATCH',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        status: 'approved',
        automation_allowed: true,
        review_notes: 'The public directory page has been reviewed, but no documented API terms or automated access permission were supplied.',
      },
    });
    expect(manualAutomationAttempt.status).toBe(400);
    expect(await manualAutomationAttempt.json()).toMatchObject({
      error: 'AUTOMATION_REQUIRES_APPROVED_DOCUMENTED_API_AND_HTTPS_TERMS',
    });

    const manualApproval = await apiRequest('/compliance/sources/' + manual.id, {
      method: 'PATCH',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        status: 'approved',
        automation_allowed: false,
        review_notes: 'Manual review only: the public page is suitable for one-off human research. Automated access remains disabled.',
      },
    });
    expect(manualApproval.status).toBe(200);
    expect(await manualApproval.json()).toMatchObject({ success: true, status: 'approved', automation_allowed: false });

    const undocumentedApi = await apiRequest('/compliance/sources', {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        name: 'Undocumented API Source',
        base_url: 'https://api.example.test',
        source_type: 'search_api',
        access_method: 'documented_api',
      },
    });
    expect(undocumentedApi.status).toBe(400);
    expect(await undocumentedApi.json()).toMatchObject({ error: 'DOCUMENTED_API_REQUIRES_TERMS_URL' });

    const credentialBaseApi = await apiRequest('/compliance/sources', {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        name: 'Credential-bearing Base URL',
        base_url: 'https://api-user:secret@api.credential.example.test',
        source_type: 'search_api',
        access_method: 'documented_api',
        terms_url: 'https://partner.example.test/terms',
      },
    });
    expect(credentialBaseApi.status).toBe(400);
    expect(await credentialBaseApi.json()).toMatchObject({ error: 'SOURCE_BASE_URL_MUST_BE_HTTPS' });

    const credentialTermsApi = await apiRequest('/compliance/sources', {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        name: 'Credential-bearing Terms URL',
        base_url: 'https://api.credential-terms.example.test',
        source_type: 'search_api',
        access_method: 'documented_api',
        terms_url: 'https://terms-user:secret@partner.example.test/terms',
      },
    });
    expect(credentialTermsApi.status).toBe(400);
    expect(await credentialTermsApi.json()).toMatchObject({ error: 'TERMS_URL_MUST_BE_HTTPS' });

    const createdApi = await apiRequest('/compliance/sources', {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        name: 'Documented Partner API',
        base_url: 'https://api.partner.example.test/v1',
        source_type: 'search_api',
        access_method: 'documented_api',
        terms_url: 'https://partner.example.test/terms',
        rate_limit_per_minute: 5,
        daily_limit: 50,
      },
    });
    expect(createdApi.status).toBe(201);
    const apiSource = await createdApi.json() as { id: string; status: string; automation_allowed: boolean };
    expect(apiSource).toMatchObject({ status: 'under_review', automation_allowed: false });

    const approvedApi = await apiRequest('/compliance/sources/' + apiSource.id, {
      method: 'PATCH',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        status: 'approved',
        automation_allowed: true,
        review_notes: 'Official API documentation and HTTPS terms were reviewed. The stated quota, endpoint scope and permitted business-data fields were checked.',
      },
    });
    expect(approvedApi.status).toBe(200);
    expect(await approvedApi.json()).toMatchObject({ success: true, status: 'approved', automation_allowed: true });

    const db = testDatabase;
    const adminQuotaEdit=await apiRequest('/compliance/sources/'+apiSource.id,{
      method:'PATCH',token:await accessToken('admin-http@test.invalid'),
      body:{rate_limit_per_minute:8,daily_limit:80},
    });
    expect(adminQuotaEdit.status).toBe(403);
    expect(await adminQuotaEdit.json()).toMatchObject({error:'OWNER_REQUIRED'});

    const invalidQuotaEdit=await apiRequest('/compliance/sources/'+apiSource.id,{
      method:'PATCH',token:await accessToken('owner-http@test.invalid'),
      body:{rate_limit_per_minute:61,daily_limit:80},
    });
    expect(invalidQuotaEdit.status).toBe(400);
    expect(await invalidQuotaEdit.json()).toMatchObject({error:'INVALID_SOURCE_QUOTA'});

    const quotaEdit=await apiRequest('/compliance/sources/'+apiSource.id,{
      method:'PATCH',token:await accessToken('owner-http@test.invalid'),
      body:{rate_limit_per_minute:8,daily_limit:80},
    });
    expect(quotaEdit.status).toBe(200);
    expect(await quotaEdit.json()).toMatchObject({
      success:true,status:'approved',automation_allowed:true,rate_limit_per_minute:8,daily_limit:80,adapter_enabled:false,
    });

    // Competing Owner edits must not silently overwrite one another when both
    // requests read the same one-second updated_at timestamp.
    const [quotaRaceTokenOne,quotaRaceTokenTwo]=await Promise.all([
      accessToken('owner-http@test.invalid'),accessToken('owner-http@test.invalid'),
    ]);
    const sourceReadBarrier=instrumentSourceRegistryReadBarrier(testDatabase,2);
    const competingQuotaEdits=await Promise.all([
      directApiRequest('/compliance/sources/'+apiSource.id,{
        method:'PATCH',token:quotaRaceTokenOne,body:{rate_limit_per_minute:9,daily_limit:81},
      },()=>sourceReadBarrier),
      directApiRequest('/compliance/sources/'+apiSource.id,{
        method:'PATCH',token:quotaRaceTokenTwo,body:{rate_limit_per_minute:10,daily_limit:82},
      },()=>sourceReadBarrier),
    ]);
    expect(competingQuotaEdits.map(response=>response.status).sort()).toEqual([200,409]);
    const quotaAfterRace=await db.prepare(
      'SELECT rate_limit_per_minute,daily_limit FROM source_registry WHERE id=?',
    ).bind(apiSource.id).first<{rate_limit_per_minute:number;daily_limit:number}>();
    expect([[9,81],[10,82]]).toContainEqual([
      quotaAfterRace?.rate_limit_per_minute,quotaAfterRace?.daily_limit,
    ]);

    // A zero daily cap is a supported hard stop and must turn off any attached adapter.
    await db.prepare("UPDATE source_registry SET adapter_id='osm_overpass_private_coffee_v1',adapter_enabled=1 WHERE id=?")
      .bind(apiSource.id).run();
    const zeroQuota=await apiRequest('/compliance/sources/'+apiSource.id,{
      method:'PATCH',token:await accessToken('owner-http@test.invalid'),
      body:{daily_limit:0},
    });
    expect(zeroQuota.status).toBe(200);
    const zeroQuotaResult=await zeroQuota.json() as {
      success:boolean;status:string;automation_allowed:boolean;rate_limit_per_minute:number;
      daily_limit:number;adapter_enabled:boolean;
    };
    expect(zeroQuotaResult).toMatchObject({
      success:true,status:'approved',automation_allowed:true,daily_limit:0,adapter_enabled:false,
    });
    expect(zeroQuotaResult.rate_limit_per_minute).toBe(quotaAfterRace?.rate_limit_per_minute);
    const quotaRow=await db.prepare('SELECT rate_limit_per_minute,daily_limit,adapter_enabled FROM source_registry WHERE id=?')
      .bind(apiSource.id).first<{rate_limit_per_minute:number;daily_limit:number;adapter_enabled:number}>();
    expect(quotaRow).toEqual({rate_limit_per_minute:quotaAfterRace!.rate_limit_per_minute,daily_limit:0,adapter_enabled:0});
    const quotaAudits=await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='source_registry_quota_updated' AND entity_id=?")
      .bind(apiSource.id).first<{count:number}>();
    expect(quotaAudits?.count).toBe(3);
    const manualRow = await db.prepare('SELECT status,access_method,terms_url,automation_allowed FROM source_registry WHERE id=?')
      .bind(manual.id).first<{status:string;access_method:string;terms_url:string|null;automation_allowed:number}>();
    const apiRow = await db.prepare('SELECT status,access_method,terms_url,automation_allowed,rate_limit_per_minute,daily_limit,adapter_enabled FROM source_registry WHERE id=?')
      .bind(apiSource.id).first<{status:string;access_method:string;terms_url:string;automation_allowed:number;rate_limit_per_minute:number;daily_limit:number;adapter_enabled:number}>();
    const audit = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action IN ('source_registry_created','source_registry_reviewed')")
      .first<{count:number}>();
    const registryCount = await db.prepare('SELECT COUNT(*) AS count FROM source_registry')
      .first<{count:number}>();
    const tasks = await db.prepare('SELECT COUNT(*) AS count FROM tasks').first<{count:number}>();

    expect(manualRow).toEqual({
      status: 'approved',
      access_method: 'manual_research',
      terms_url: null,
      automation_allowed: 0,
    });
    expect(apiRow).toMatchObject({
      status: 'approved',
      access_method: 'documented_api',
      terms_url: 'https://partner.example.test/terms',
      automation_allowed: 1,
      rate_limit_per_minute:quotaAfterRace!.rate_limit_per_minute,
      daily_limit:0,
      adapter_enabled:0,
    });
    expect(audit?.count).toBe(4);
    expect(registryCount?.count).toBe(2);
    expect(tasks?.count).toBe(0);
  });

  it('enforces the actual 1-per-minute and 10-per-day ceiling for the exact SCOUT provider', async () => {
    const db=testDatabase;
    const ownerToken=await accessToken('owner-http@test.invalid');
    const overMinuteCreate=await apiRequest('/compliance/sources',{
      method:'POST',token:ownerToken,
      body:{
        name:'SCOUT Overpass over-minute',base_url:'https://overpass.private.coffee/api/interpreter',
        source_type:'open_dataset',terms_url:'https://overpass.private.coffee/',
        access_method:'documented_api',rate_limit_per_minute:2,daily_limit:10,
      },
    });
    expect(overMinuteCreate.status).toBe(400);
    expect(await overMinuteCreate.json()).toMatchObject({error:'INVALID_SOURCE_QUOTA'});

    const overDailyCreate=await apiRequest('/compliance/sources',{
      method:'POST',token:ownerToken,
      body:{
        name:'SCOUT Overpass over-daily',base_url:'https://overpass.private.coffee/api/interpreter',
        source_type:'open_dataset',terms_url:'https://overpass.private.coffee/',
        access_method:'documented_api',rate_limit_per_minute:1,daily_limit:11,
      },
    });
    expect(overDailyCreate.status).toBe(400);
    expect(await overDailyCreate.json()).toMatchObject({error:'INVALID_SOURCE_QUOTA'});

    const createdScoutSource=await apiRequest('/compliance/sources',{
      method:'POST',token:ownerToken,
      body:{
        name:'SCOUT Overpass quota test',base_url:'HTTPS://OVERPASS.PRIVATE.COFFEE:443/api/interpreter/?source=owner#quota',
        source_type:'open_dataset',terms_url:'https://overpass.private.coffee/',
        access_method:'documented_api',rate_limit_per_minute:1,daily_limit:10,
      },
    });
    expect(createdScoutSource.status).toBe(201);
    const scoutSource=await createdScoutSource.json() as {id:string};
    const sourceId=scoutSource.id;
    const normalizedScoutSource=await db.prepare('SELECT base_url FROM source_registry WHERE id=?')
      .bind(sourceId).first<{base_url:string}>();
    expect(normalizedScoutSource?.base_url).toBe(SCOUT_OVERPASS_ENDPOINT);

    const overMinute=await apiRequest('/compliance/sources/'+sourceId,{
      method:'PATCH',token:await accessToken('owner-http@test.invalid'),
      body:{rate_limit_per_minute:2,daily_limit:10},
    });
    expect(overMinute.status).toBe(400);
    expect(await overMinute.json()).toMatchObject({error:'INVALID_SOURCE_QUOTA'});

    const overDaily=await apiRequest('/compliance/sources/'+sourceId,{
      method:'PATCH',token:await accessToken('owner-http@test.invalid'),
      body:{rate_limit_per_minute:1,daily_limit:11},
    });
    expect(overDaily.status).toBe(400);
    expect(await overDaily.json()).toMatchObject({error:'INVALID_SOURCE_QUOTA'});

    const validQuota=await apiRequest('/compliance/sources/'+sourceId,{
      method:'PATCH',token:await accessToken('owner-http@test.invalid'),
      body:{rate_limit_per_minute:1,daily_limit:8},
    });
    expect(validQuota.status).toBe(200);
    expect(await validQuota.json()).toMatchObject({
      success:true,status:'under_review',automation_allowed:false,
      rate_limit_per_minute:1,daily_limit:8,adapter_enabled:false,
    });
    const saved=await db.prepare(
      'SELECT rate_limit_per_minute,daily_limit,adapter_enabled FROM source_registry WHERE id=?',
    ).bind(sourceId).first();
    expect(saved).toEqual({rate_limit_per_minute:1,daily_limit:8,adapter_enabled:0});

    const ownerApproval=await apiRequest('/compliance/sources/'+sourceId,{
      method:'PATCH',token:ownerToken,
      body:{
        status:'approved',
        automation_allowed:true,
        review_notes:'Reviewed the exact Overpass API endpoint, provider terms, fixed Karachi query scope and enforced request quotas.',
      },
    });
    expect(ownerApproval.status).toBe(200);
    expect(await ownerApproval.json()).toMatchObject({
      success:true,status:'approved',automation_allowed:true,adapter_enabled:false,
    });

    // A stale adapter-enable request must not override a concurrent Owner quota
    // stop, even when both requests read within the same SQLite timestamp second.
    const [enableToken,quotaStopToken]=await Promise.all([
      accessToken('owner-http@test.invalid'),accessToken('owner-http@test.invalid'),
    ]);
    const adapterReadBarrier=instrumentSourceRegistryReadBarrier(testDatabase,2);
    const [adapterEnable,quotaStop]=await Promise.all([
      directApiRequest('/compliance/sources/'+sourceId+'/scout-adapter',{
        method:'PATCH',token:enableToken,body:{enabled:true},
      },()=>adapterReadBarrier),
      directApiRequest('/compliance/sources/'+sourceId,{
        method:'PATCH',token:quotaStopToken,body:{daily_limit:0},
      },()=>adapterReadBarrier),
    ]);
    expect([adapterEnable.status,quotaStop.status].sort()).toEqual([200,409]);

    const finalScoutState=await db.prepare(
      'SELECT status,automation_allowed,rate_limit_per_minute,daily_limit,adapter_id,adapter_enabled FROM source_registry WHERE id=?',
    ).bind(sourceId).first();
    expect([
      {status:'approved',automation_allowed:1,rate_limit_per_minute:1,daily_limit:0,adapter_id:null,adapter_enabled:0},
      {status:'approved',automation_allowed:1,rate_limit_per_minute:1,daily_limit:8,adapter_id:'osm_overpass_private_coffee_v1',adapter_enabled:1},
    ]).toContainEqual(finalScoutState);

    const raceAudits=await db.prepare(
      "SELECT (SELECT COUNT(*) FROM audit_log WHERE action='scout_adapter_toggled' AND entity_id=?) AS adapter_toggles,"+
      "(SELECT COUNT(*) FROM audit_log WHERE action='source_registry_quota_updated' AND entity_id=?) AS quota_updates",
    ).bind(sourceId,sourceId).first();
    expect(raceAudits).toEqual({adapter_toggles:adapterEnable.status===200?1:0,quota_updates:quotaStop.status===200?2:1});
  });

  it('enforces the SCOUT quota ceiling for legacy stored endpoint variants', async () => {
    const db=testDatabase;
    const ownerToken=await accessToken('owner-http@test.invalid');
    const sourceId='legacy-scout-quota-variant';
    await db.prepare(
      "INSERT INTO source_registry(id,name,base_url,source_type,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES(?,?,?,'open_dataset','documented_api','under_review',0,1,10)",
    ).bind(
      sourceId,
      'Legacy SCOUT endpoint variant',
      'HTTPS://OVERPASS.PRIVATE.COFFEE:443/api/interpreter/?legacy=1#old',
    ).run();

    const overMinute=await apiRequest('/compliance/sources/'+sourceId,{
      method:'PATCH',token:ownerToken,body:{rate_limit_per_minute:2,daily_limit:10},
    });
    expect(overMinute.status).toBe(400);
    expect(await overMinute.json()).toMatchObject({error:'INVALID_SOURCE_QUOTA'});

    const overDaily=await apiRequest('/compliance/sources/'+sourceId,{
      method:'PATCH',token:ownerToken,body:{rate_limit_per_minute:1,daily_limit:11},
    });
    expect(overDaily.status).toBe(400);
    expect(await overDaily.json()).toMatchObject({error:'INVALID_SOURCE_QUOTA'});

    const valid=await apiRequest('/compliance/sources/'+sourceId,{
      method:'PATCH',token:ownerToken,body:{rate_limit_per_minute:1,daily_limit:8},
    });
    expect(valid.status).toBe(200);
    expect(await db.prepare(
      'SELECT base_url,rate_limit_per_minute,daily_limit FROM source_registry WHERE id=?',
    ).bind(sourceId).first()).toEqual({
      base_url:'HTTPS://OVERPASS.PRIVATE.COFFEE:443/api/interpreter/?legacy=1#old',
      rate_limit_per_minute:1,daily_limit:8,
    });
  });

  it('blocks approval of a legacy source with an embedded credential in its base URL', async () => {
    const db = testDatabase;
    await db.prepare(
      "INSERT INTO source_registry(id,name,base_url,source_type,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES('legacy-bad-base-approval','Legacy malformed base','https://source-user:source-secret@approval.example.test','directory','manual_research','under_review',0,1,20)",
    ).run();

    const response = await apiRequest('/compliance/sources/legacy-bad-base-approval', {
      method: 'PATCH',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        status:'approved',
        automation_allowed:false,
        review_notes:'This legacy URL has embedded credentials, so it cannot be approved until replaced with a clean HTTPS reference.',
      },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({error:'SOURCE_BASE_URL_MUST_BE_CREDENTIAL_FREE_HTTPS'});

    const stored = await db.prepare('SELECT base_url,status,automation_allowed FROM source_registry WHERE id=?')
      .bind('legacy-bad-base-approval')
      .first<{base_url:string;status:string;automation_allowed:number}>();
    expect(stored).toEqual({
      base_url:'https://source-user:source-secret@approval.example.test',
      status:'under_review',
      automation_allowed:0,
    });
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='source_registry_reviewed'")
      .first<{count:number}>();
    expect(audits?.count).toBe(0);
  });

  it('redacts credential-bearing legacy registry URLs on read without changing stored data', async () => {
    const db = testDatabase;
    await db.prepare(
      "INSERT INTO source_registry(id,name,base_url,source_type,terms_url,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES('legacy-secret-registry','Legacy unsafe source','https://registry-user:registry-secret@legacy.example.test','search_api','https://terms-user:terms-secret@legacy.example.test/terms','documented_api','approved',1,5,50)",
    ).run();

    const response = await apiRequest('/compliance/sources', {
      token: await accessToken('owner-http@test.invalid'),
    });
    expect(response.status).toBe(200);
    const responseText = await response.text();
    expect(responseText).not.toContain('registry-user');
    expect(responseText).not.toContain('registry-secret');
    expect(responseText).not.toContain('terms-user');
    expect(responseText).not.toContain('terms-secret');

    const payload = JSON.parse(responseText) as {
      sources: Array<{
        id:string;base_url:string;terms_url:string|null;automation_allowed:number;url_validation_error:boolean;
      }>;
    };
    const exposed = payload.sources.find(source => source.id === 'legacy-secret-registry');
    expect(exposed).toMatchObject({
      base_url:'',
      terms_url:null,
      automation_allowed:0,
      url_validation_error:true,
    });

    const stored = await db.prepare('SELECT base_url,terms_url,status,automation_allowed FROM source_registry WHERE id=?')
      .bind('legacy-secret-registry')
      .first<{base_url:string;terms_url:string;status:string;automation_allowed:number}>();
    expect(stored).toEqual({
      base_url:'https://registry-user:registry-secret@legacy.example.test',
      terms_url:'https://terms-user:terms-secret@legacy.example.test/terms',
      status:'approved',
      automation_allowed:1,
    });
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='source_registry_created'")
      .first<{count:number}>();
    expect(audits?.count).toBe(0);
  });

  it('keeps privacy deletion preview owner-only and proves it performs no writes or data disclosure', async () => {
    const privateBody = 'PRIVATE CUSTOMER MESSAGE BODY FOR DELETION PREVIEW TEST';
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO conversations(id,business_id,contact_id,channel,status,language) VALUES ('privacy-conversation-http','business-http','contact-http','email','open','en')",
      ),
      testDatabase.prepare(
        "INSERT INTO messages(id,conversation_id,direction,body,approval_status) VALUES ('privacy-message-http','privacy-conversation-http','inbound',?,'not_applicable')",
      ).bind(privateBody),
      testDatabase.prepare(
        "INSERT INTO contact_permissions(id,contact_id,channel,purpose,evidence_ref,status) VALUES ('privacy-permission-http','contact-http','email','customer_requested_service_response','private-evidence-reference-for-preview','granted')",
      ),
    ]);

    const adminAttempt = await apiRequest('/compliance/privacy/deletion-preview', {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body: { business_id: 'business-http' },
    });
    expect(adminAttempt.status).toBe(403);
    expect(await adminAttempt.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const countSql = "SELECT " +
      "(SELECT COUNT(*) FROM contacts WHERE business_id='business-http') AS contacts," +
      "(SELECT COUNT(*) FROM contact_permissions WHERE contact_id='contact-http') AS permissions," +
      "(SELECT COUNT(*) FROM conversations WHERE business_id='business-http') AS conversations," +
      "(SELECT COUNT(*) FROM messages WHERE conversation_id='privacy-conversation-http') AS messages," +
      "(SELECT COUNT(*) FROM proposals WHERE business_id='business-http') AS proposals," +
      "(SELECT COUNT(*) FROM audit_log) AS audits";
    const before = await testDatabase.prepare(countSql)
      .first<{contacts:number;permissions:number;conversations:number;messages:number;proposals:number;audits:number}>();

    const preview = await apiRequest('/compliance/privacy/deletion-preview', {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: { business_id: 'business-http' },
    });
    expect(preview.status).toBe(200);
    const previewText = await preview.text();
    const result = JSON.parse(previewText) as {
      business: { id: string; name: string };
      counts: Record<string, number>;
      protected_financial_records: number;
      deletion_supported: boolean;
      manual_review_required: boolean;
      notes: string[];
    };
    expect(result).toMatchObject({
      business: { id: 'business-http', name: 'HTTP Test Business' },
      counts: {
        contacts: 1,
        contact_permissions: 1,
        conversations: 1,
        messages: 1,
        discovery_records: 1,
        proposals: 1,
        deals: 0,
      },
      protected_financial_records: 1,
      deletion_supported: false,
      manual_review_required: true,
    });
    expect(previewText).not.toContain(privateBody);
    expect(previewText).not.toContain('decision-maker@example.com');
    expect(previewText).not.toContain('private-evidence-reference-for-preview');
    expect(result.notes.join(' ')).toContain('Dry-run only');
    expect(result.notes.join(' ')).toContain('retention review');

    const after = await testDatabase.prepare(countSql)
      .first<{contacts:number;permissions:number;conversations:number;messages:number;proposals:number;audits:number}>();
    expect(after).toEqual(before);
  });

  it('records a factual discovery atomically without automatically creating a proposal or sending a message', async () => {
    const path = '/crm/businesses/business-http/discoveries';
    const input = {
      interaction_date: '2026-12-18',
      interaction_type: 'in_person',
      decision_maker_status: 'confirmed',
      interest_level: 'high',
      existing_digital_setup: 'Instagram page; no official website confirmed.',
      confirmed_need: 'Manager says menu prices are often out of date online.',
      requested_scope: 'Mobile-friendly menu and location page.',
      timeline: 'Within one month',
      budget_context: 'Not discussed',
      proposal_requested: true,
      proposal_request_evidence: 'Manager verbally asked for a written proposal during the meeting.',
      next_step: 'Prepare a scope draft after verifying menu and branch details.',
      follow_up_on: '2026-12-21',
    };

    const viewerAttempt = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('viewer-http@test.invalid'),
      body: input,
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({ error: 'FORBIDDEN' });

    const invalidFutureDate = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...input, interaction_date: '2099-12-31' },
    });
    expect(invalidFutureDate.status).toBe(400);
    expect(await invalidFutureDate.json()).toMatchObject({ error: 'INVALID_DISCOVERY_RECORD' });

    const missingProposalEvidence = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...input, proposal_request_evidence: '' },
    });
    expect(missingProposalEvidence.status).toBe(400);
    expect(await missingProposalEvidence.json()).toMatchObject({ error: 'INVALID_DISCOVERY_RECORD' });

    const unknownDecisionMakerProposalRequest = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...input, decision_maker_status: 'unknown' },
    });
    expect(unknownDecisionMakerProposalRequest.status).toBe(400);
    expect(await unknownDecisionMakerProposalRequest.json()).toMatchObject({error:'INVALID_DISCOVERY_RECORD'});

    const nonDecisionMakerProposalRequest = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...input, decision_maker_status: 'not_decision_maker' },
    });
    expect(nonDecisionMakerProposalRequest.status).toBe(400);
    expect(await nonDecisionMakerProposalRequest.json()).toMatchObject({error:'INVALID_DISCOVERY_RECORD'});

    const nonDecisionMakerNoProposal = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: {
        ...input,
        decision_maker_status: 'not_decision_maker',
        proposal_requested: false,
        proposal_request_evidence: '',
      },
    });
    expect(nonDecisionMakerNoProposal.status).toBe(201);
    const nonDecisionMakerBody = await nonDecisionMakerNoProposal.json() as {id:string;proposal_created:boolean;message_sent:boolean};
    expect(nonDecisionMakerBody).toMatchObject({proposal_created:false,message_sent:false});
    await testDatabase.prepare('DELETE FROM discovery_records WHERE id=?').bind(nonDecisionMakerBody.id).run();
    await testDatabase.prepare("DELETE FROM lead_events WHERE event_type='customer_discovery_recorded' AND json_extract(payload_json,'$.discovery_id')=?")
      .bind(nonDecisionMakerBody.id).run();
    await testDatabase.prepare("DELETE FROM audit_log WHERE action='customer_discovery_recorded' AND entity_id=?")
      .bind(nonDecisionMakerBody.id).run();

    const before = await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM discovery_records WHERE business_id='business-http') AS discoveries," +
      "(SELECT COUNT(*) FROM proposals WHERE business_id='business-http') AS proposals," +
      "(SELECT COUNT(*) FROM messages) AS messages," +
      "(SELECT COUNT(*) FROM lead_events WHERE event_type='customer_discovery_recorded') AS events," +
      "(SELECT COUNT(*) FROM audit_log WHERE action='customer_discovery_recorded') AS audits",
    ).first<{discoveries:number;proposals:number;messages:number;events:number;audits:number}>();

    const createdResponse = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: input,
    });
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json() as {
      id: string;
      business_id: string;
      proposal_created: boolean;
      message_sent: boolean;
    };
    expect(created).toMatchObject({
      business_id: 'business-http',
      proposal_created: false,
      message_sent: false,
    });

    const after = await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM discovery_records WHERE business_id='business-http') AS discoveries," +
      "(SELECT COUNT(*) FROM proposals WHERE business_id='business-http') AS proposals," +
      "(SELECT COUNT(*) FROM messages) AS messages," +
      "(SELECT COUNT(*) FROM lead_events WHERE event_type='customer_discovery_recorded') AS events," +
      "(SELECT COUNT(*) FROM audit_log WHERE action='customer_discovery_recorded') AS audits",
    ).first<{discoveries:number;proposals:number;messages:number;events:number;audits:number}>();
    expect(after).toEqual({
      discoveries: (before?.discoveries ?? 0) + 1,
      proposals: before?.proposals ?? 0,
      messages: before?.messages ?? 0,
      events: (before?.events ?? 0) + 1,
      audits: (before?.audits ?? 0) + 1,
    });

    const row = await testDatabase.prepare(
      'SELECT recorded_by_member_id,proposal_requested,proposal_request_evidence,follow_up_on FROM discovery_records WHERE id=?',
    ).bind(created.id).first<{recorded_by_member_id:string;proposal_requested:number;proposal_request_evidence:string;follow_up_on:string}>();
    expect(row).toEqual({
      recorded_by_member_id: 'operator-http',
      proposal_requested: 1,
      proposal_request_evidence: input.proposal_request_evidence,
      follow_up_on: input.follow_up_on,
    });
  });

  it('records an audited field visit outcome without creating discovery, consent or outreach', async () => {
    const path = '/crm/businesses/business-http/field-visits';
    const input = {
      visit_date: '2026-12-18',
      outcome: 'owner_unavailable',
      notes: 'Visited the business; owner was not available.',
      next_step: 'Return another day; no contact permission recorded.',
    };

    const viewerAttempt = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('viewer-http@test.invalid'),
      body: input,
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({ error: 'FORBIDDEN' });

    const invalidDate = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...input, visit_date: '2099-12-31' },
    });
    expect(invalidDate.status).toBe(400);
    expect(await invalidDate.json()).toMatchObject({ error: 'INVALID_FIELD_VISIT' });

    const invalidOutcome = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...input, outcome: 'ready_to_buy' },
    });
    expect(invalidOutcome.status).toBe(400);

    const before = await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM lead_events WHERE business_id='business-http' AND event_type='field_visit_recorded') AS visits," +
      "(SELECT COUNT(*) FROM audit_log WHERE action='field_visit_recorded') AS audits," +
      "(SELECT COUNT(*) FROM discovery_records WHERE business_id='business-http') AS discoveries," +
      "(SELECT COUNT(*) FROM contact_permissions) AS permissions," +
      "(SELECT COUNT(*) FROM proposals) AS proposals," +
      "(SELECT COUNT(*) FROM messages) AS messages," +
      "(SELECT COUNT(*) FROM tasks) AS tasks",
    ).first<{visits:number;audits:number;discoveries:number;permissions:number;proposals:number;messages:number;tasks:number}>();

    const createdResponse = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: input,
    });
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json() as {
      id:string;business_id:string;visit_logged:boolean;contact_permission_changed:boolean;
      customer_contacted:boolean;discovery_created:boolean;proposal_created:boolean;
    };
    expect(created).toMatchObject({
      business_id:'business-http',
      visit_logged:true,
      contact_permission_changed:false,
      customer_contacted:false,
      discovery_created:false,
      proposal_created:false,
    });

    const after = await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM lead_events WHERE business_id='business-http' AND event_type='field_visit_recorded') AS visits," +
      "(SELECT COUNT(*) FROM audit_log WHERE action='field_visit_recorded') AS audits," +
      "(SELECT COUNT(*) FROM discovery_records WHERE business_id='business-http') AS discoveries," +
      "(SELECT COUNT(*) FROM contact_permissions) AS permissions," +
      "(SELECT COUNT(*) FROM proposals) AS proposals," +
      "(SELECT COUNT(*) FROM messages) AS messages," +
      "(SELECT COUNT(*) FROM tasks) AS tasks",
    ).first<{visits:number;audits:number;discoveries:number;permissions:number;proposals:number;messages:number;tasks:number}>();
    expect(after).toEqual({
      visits:(before?.visits ?? 0)+1,
      audits:(before?.audits ?? 0)+1,
      discoveries:before?.discoveries ?? 0,
      permissions:before?.permissions ?? 0,
      proposals:before?.proposals ?? 0,
      messages:before?.messages ?? 0,
      tasks:before?.tasks ?? 0,
    });

    const event = await testDatabase.prepare(
      "SELECT payload_json FROM lead_events WHERE business_id='business-http' AND event_type='field_visit_recorded' ORDER BY created_at DESC LIMIT 1",
    ).first<{payload_json:string}>();
    expect(JSON.parse(event!.payload_json)).toMatchObject({
      field_visit_id:created.id,
      visit_date:input.visit_date,
      outcome:input.outcome,
      notes:input.notes,
      next_step:input.next_step,
    });

    const profile = await apiRequest('/crm/businesses/business-http', {
      token: await accessToken('operator-http@test.invalid'),
    });
    expect(profile.status).toBe(200);
    const profileBody = await profile.json() as {
      field_visits:{id:string;visit_date:string;outcome:string;notes:string;next_step:string}[];
    };
    expect(profileBody.field_visits).toContainEqual(expect.objectContaining({
      id:created.id,
      visit_date:input.visit_date,
      outcome:input.outcome,
      notes:input.notes,
      next_step:input.next_step,
    }));
  });

  it('records a field visit outcome with an audit trail and no implied discovery or consent', async () => {
    const path = '/crm/businesses/business-http/field-visits';
    const input = {
      visit_date: '2026-12-18',
      outcome: 'owner_unavailable',
      notes: 'Visited the business; owner was not available.',
      next_step: 'Return another day; no contact permission recorded.',
    };

    const viewerAttempt = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('viewer-http@test.invalid'),
      body: input,
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({ error: 'FORBIDDEN' });

    const invalidDate = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...input, visit_date: '2099-12-31' },
    });
    expect(invalidDate.status).toBe(400);
    expect(await invalidDate.json()).toMatchObject({ error: 'INVALID_FIELD_VISIT' });

    const invalidOutcome = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...input, outcome: 'ready_to_buy' },
    });
    expect(invalidOutcome.status).toBe(400);

    const before = await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM lead_events WHERE business_id='business-http' AND event_type='field_visit_recorded') AS visits," +
      "(SELECT COUNT(*) FROM audit_log WHERE action='field_visit_recorded') AS audits," +
      "(SELECT COUNT(*) FROM discovery_records WHERE business_id='business-http') AS discoveries," +
      "(SELECT COUNT(*) FROM contact_permissions) AS permissions," +
      "(SELECT COUNT(*) FROM proposals) AS proposals," +
      "(SELECT COUNT(*) FROM messages) AS messages," +
      "(SELECT COUNT(*) FROM tasks) AS tasks",
    ).first<{visits:number;audits:number;discoveries:number;permissions:number;proposals:number;messages:number;tasks:number}>();

    const createdResponse = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: input,
    });
    expect(createdResponse.status).toBe(201);
    const created = await createdResponse.json() as {
      id:string;business_id:string;visit_logged:boolean;contact_permission_changed:boolean;
      customer_contacted:boolean;discovery_created:boolean;proposal_created:boolean;
    };
    expect(created).toMatchObject({
      business_id:'business-http',
      visit_logged:true,
      contact_permission_changed:false,
      customer_contacted:false,
      discovery_created:false,
      proposal_created:false,
    });

    const after = await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM lead_events WHERE business_id='business-http' AND event_type='field_visit_recorded') AS visits," +
      "(SELECT COUNT(*) FROM audit_log WHERE action='field_visit_recorded') AS audits," +
      "(SELECT COUNT(*) FROM discovery_records WHERE business_id='business-http') AS discoveries," +
      "(SELECT COUNT(*) FROM contact_permissions) AS permissions," +
      "(SELECT COUNT(*) FROM proposals) AS proposals," +
      "(SELECT COUNT(*) FROM messages) AS messages," +
      "(SELECT COUNT(*) FROM tasks) AS tasks",
    ).first<{visits:number;audits:number;discoveries:number;permissions:number;proposals:number;messages:number;tasks:number}>();
    expect(after).toEqual({
      visits:(before?.visits ?? 0)+1,
      audits:(before?.audits ?? 0)+1,
      discoveries:before?.discoveries ?? 0,
      permissions:before?.permissions ?? 0,
      proposals:before?.proposals ?? 0,
      messages:before?.messages ?? 0,
      tasks:before?.tasks ?? 0,
    });

    const event = await testDatabase.prepare(
      "SELECT payload_json FROM lead_events WHERE business_id='business-http' AND event_type='field_visit_recorded' ORDER BY created_at DESC LIMIT 1",
    ).first<{payload_json:string}>();
    expect(JSON.parse(event!.payload_json)).toMatchObject({
      field_visit_id:created.id,
      visit_date:input.visit_date,
      outcome:input.outcome,
      notes:input.notes,
      next_step:input.next_step,
    });

    const profile = await apiRequest('/crm/businesses/business-http', {
      token: await accessToken('operator-http@test.invalid'),
    });
    expect(profile.status).toBe(200);
    const profileBody = await profile.json() as {
      field_visits:{id:string;visit_date:string;outcome:string;notes:string;next_step:string}[];
    };
    expect(profileBody.field_visits).toContainEqual(expect.objectContaining({
      id:created.id,
      visit_date:input.visit_date,
      outcome:input.outcome,
      notes:input.notes,
      next_step:input.next_step,
    }));
  });

  it('rejects business evidence URLs with embedded credentials before writing any evidence', async () => {
    const createPath = '/crm/businesses/business-http/sources';
    const db = testDatabase;
    const invalidUrls = [
      'https://source-user:secret@business.example.test/about',
      'http://source-user@business.example.test/about',
    ];

    for (const source_url of invalidUrls) {
      const response = await apiRequest(createPath, {
        method: 'POST',
        token: await accessToken('owner-http@test.invalid'),
        body: {
          source_name: 'Credential-bearing source',
          collection_method: 'permitted_public_page',
          source_url,
          evidence_summary: 'This record must be rejected before it is stored.',
        },
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: 'INVALID_SOURCE_URL' });
    }

    await db.prepare(
      "INSERT INTO source_registry(id,name,base_url,source_type,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES('legacy-bad-registry','Legacy malformed registry','https://source-user:secret@business.example.test','official_website','manual_research','approved',0,1,10)",
    ).run();
    const malformedRegistryAttempt = await apiRequest(createPath, {
      method: 'POST',
      token: await accessToken('owner-http@test.invalid'),
      body: {
        source_name: 'Legacy registry-linked source',
        collection_method: 'permitted_public_page',
        source_url: 'https://business.example.test/about',
        evidence_summary: 'This legacy registry base URL contains embedded credentials.',
        registry_id: 'legacy-bad-registry',
      },
    });
    expect(malformedRegistryAttempt.status).toBe(400);
    expect(await malformedRegistryAttempt.json()).toMatchObject({ error: 'INVALID_REGISTRY_BASE_URL' });

    const sources = await db.prepare('SELECT COUNT(*) AS count FROM sources WHERE business_id=?')
      .bind('business-http').first<{count:number}>();
    const sourceEvents = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE business_id=? AND event_type='source_added'")
      .bind('business-http').first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='source_added'")
      .first<{count:number}>();
    expect(sources?.count).toBe(0);
    expect(sourceEvents?.count).toBe(0);
    expect(audits?.count).toBe(0);
  });

  it('keeps newly captured source evidence unverified until one Owner review is atomically recorded', async () => {
    const createPath = '/crm/businesses/business-http/sources';
    const input = {
      source_name: 'Official Business Contact Page',
      collection_method: 'permitted_public_page',
      source_url: 'https://business.example.test/about',
      evidence_summary: 'Official business website lists the contact page and branch information.',
    };

    const viewerCapture = await apiRequest(createPath, {
      method: 'POST',
      token: await accessToken('viewer-http@test.invalid'),
      body: input,
    });
    expect(viewerCapture.status).toBe(403);
    expect(await viewerCapture.json()).toMatchObject({ error: 'FORBIDDEN' });

    const captured = await apiRequest(createPath, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: input,
    });
    expect(captured.status).toBe(201);
    const source = await captured.json() as { id: string; status: string };
    expect(source.status).toBe('unverified');

    const db = testDatabase;
    const beforeReview = await db.prepare('SELECT status,source_url,collection_method FROM sources WHERE id=?')
      .bind(source.id).first<{status:string;source_url:string;collection_method:string}>();
    expect(beforeReview).toEqual({
      status: 'unverified',
      source_url: input.source_url,
      collection_method: input.collection_method,
    });

    const path = '/crm/businesses/business-http/sources/' + source.id + '/review';
    const reviewBody = {
      status: 'verified',
      review_note: 'Owner checked the source and confirmed it supports this specific fact.',
    };
    const adminReview = await apiRequest(path, {
      method: 'PATCH',
      token: await accessToken('admin-http@test.invalid'),
      body: reviewBody,
    });
    expect(adminReview.status).toBe(403);
    expect(await adminReview.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const invalidReview = await apiRequest(path, {
      method: 'PATCH',
      token: await accessToken('owner-http@test.invalid'),
      body: { ...reviewBody, review_note: 'ok' },
    });
    expect(invalidReview.status).toBe(400);
    expect(await invalidReview.json()).toMatchObject({ error: 'INVALID_SOURCE_REVIEW' });

    const ownerToken = await accessToken('owner-http@test.invalid');
    const [first, second] = await Promise.all([
      apiRequest(path, { method: 'PATCH', token: ownerToken, body: reviewBody }),
      apiRequest(path, { method: 'PATCH', token: ownerToken, body: reviewBody }),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    const duplicateReview = await apiRequest(path, {
      method: 'PATCH',
      token: ownerToken,
      body: reviewBody,
    });
    expect(duplicateReview.status).toBe(409);
    expect(await duplicateReview.json()).toMatchObject({ error: 'SOURCE_REVIEW_ALREADY_RECORDED' });

    const verified = await db.prepare('SELECT status,evidence_summary FROM sources WHERE id=?')
      .bind(source.id).first<{status:string;evidence_summary:string}>();
    expect(verified).toEqual({ status: 'verified', evidence_summary: input.evidence_summary });

    const events = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='source_reviewed' AND business_id='business-http'")
      .first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='source_reviewed' AND entity_id=?")
      .bind(source.id).first<{count:number}>();
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
  });

  it('runs one owner-triggered LENS page inspection only after exact-host manual source approval', async () => {
    const db=testDatabase;
    const sourceId='lens-public-page-http';
    const registryId='lens-official-site-http';
    await db.batch([
      db.prepare("INSERT INTO sources(id,business_id,source_url,source_name,collection_method,evidence_summary) VALUES(?,?,?,?,?,?)")
        .bind(sourceId,'business-http','https://lens-business.example.com/about','Official business website','permitted_public_page',''),
      db.prepare("INSERT INTO source_registry(id,name,base_url,source_type,terms_url,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes) VALUES(?,?,?,?,?,?,'under_review',0,1,10,NULL,NULL,NULL)")
        .bind(registryId,'Lens business website','https://lens-business.example.com','official_website','https://lens-business.example.com/terms','manual_research'),
    ]);

    const path='/crm/businesses/business-http/sources/'+sourceId+'/inspect';
    const briefPath='/crm/businesses/business-http/sources/'+sourceId+'/review-brief';
    const briefBeforeInspection=await apiRequest(briefPath,{method:'POST',token:await accessToken('owner-http@test.invalid'),body:{}});
    expect(briefBeforeInspection.status).toBe(409);
    expect(await briefBeforeInspection.json()).toMatchObject({error:'LENS_INSPECTION_REQUIRED'});
    const underReview=await apiRequest(path,{method:'POST',token:await accessToken('owner-http@test.invalid'),body:{}});
    expect(underReview.status).toBe(409);
    expect(await underReview.json()).toMatchObject({error:'OWNER_APPROVED_WEBSITE_SOURCE_REQUIRED'});

    await db.prepare(
      "UPDATE source_registry SET status='approved',approved_by_member_id='owner-http',reviewed_at=CURRENT_TIMESTAMP,review_notes='Owner reviewed the official website and terms for one-page manual inspection.' WHERE id=?",
    ).bind(registryId).run();

    const html='<!doctype html><html><head><title>Lens Business Demo</title><meta name="description" content="Official public business page."><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><h1>Our restaurant</h1><a href="https://wa.me/923001234567">WhatsApp</a></body></html>';
    network.use(http.get('https://lens-business.example.com/about',()=>new HttpResponse(html,{
      status:200,headers:{'content-type':'text/html; charset=utf-8'},
    })));

    const operatorRequest=await apiRequest(path,{method:'POST',token:await accessToken('operator-http@test.invalid'),body:{}});
    expect(operatorRequest.status).toBe(403);
    expect(await operatorRequest.json()).toMatchObject({error:'OWNER_REQUIRED'});

    const result=await apiRequest(path,{method:'POST',token:await accessToken('owner-http@test.invalid'),body:{}});
    expect(result.status).toBe(200);
    const data=await result.json() as {inspection:{source_id:string;registry_source_id:string;inspection:{title:string;description:string;headings:string[];has_whatsapp_link:boolean}};notes:string[]};
    expect(data.inspection).toMatchObject({
      source_id:sourceId,
      registry_source_id:registryId,
      inspection:{title:'Lens Business Demo',description:'Official public business page.',headings:['Our restaurant'],has_whatsapp_link:true},
    });
    expect(data.notes.join(' ')).toContain('links were not followed');

    const event=await db.prepare(
      "SELECT payload_json FROM lead_events WHERE business_id='business-http' AND event_type='lens_website_inspection' ORDER BY created_at DESC LIMIT 1",
    ).first<{payload_json:string}>();
    expect(JSON.parse(event?.payload_json||'{}')).toMatchObject({source_id:sourceId,registry_source_id:registryId});
    const detail=await apiRequest('/crm/businesses/business-http',{token:await accessToken('owner-http@test.invalid')});
    const detailData=await detail.json() as {sources:{id:string;latest_lens_inspection_json:string|null}[]};
    const stored=detailData.sources.find(item=>item.id===sourceId);
    expect(JSON.parse(stored?.latest_lens_inspection_json||'{}')).toMatchObject({source_id:sourceId,inspection:{title:'Lens Business Demo'}});

    const scoreCountBeforeBrief=await db.prepare("SELECT COUNT(*) AS count FROM lead_scores WHERE business_id='business-http'")
      .first<{count:number}>();
    const priorityBeforeBrief=await db.prepare("SELECT priority FROM businesses WHERE id='business-http'")
      .first<{priority:string|null}>();
    const operatorBrief=await apiRequest(briefPath,{method:'POST',token:await accessToken('operator-http@test.invalid'),body:{}});
    expect(operatorBrief.status).toBe(403);
    expect(await operatorBrief.json()).toMatchObject({error:'OWNER_REQUIRED'});
    const briefResponse=await apiRequest(briefPath,{method:'POST',token:await accessToken('owner-http@test.invalid'),body:{}});
    expect(briefResponse.status).toBe(201);
    const briefData=await briefResponse.json() as {brief:{kind:string;business_name:string;source_id:string;findings:{code:string}[];review_questions:string[];safeguards:string[];no_customer_message_created:boolean;no_score_or_priority_changed:boolean};notes:string[]};
    expect(briefData.brief).toMatchObject({
      kind:'internal_lens_review_brief',
      source_id:sourceId,
      no_customer_message_created:true,
      no_score_or_priority_changed:true,
    });
    expect(briefData.brief.findings.map(item=>item.code)).toContain('open_graph_metadata_incomplete');
    expect(briefData.brief.safeguards.join(' ')).toContain('No buyer intent');
    expect(briefData.notes.join(' ')).toContain('not a customer-facing proposal');

    const briefEvent=await db.prepare(
      "SELECT payload_json FROM lead_events WHERE business_id='business-http' AND event_type='lens_internal_review_brief_created' ORDER BY created_at DESC LIMIT 1",
    ).first<{payload_json:string}>();
    expect(JSON.parse(briefEvent?.payload_json||'{}')).toMatchObject({
      kind:'internal_lens_review_brief',
      source_id:sourceId,
      no_customer_message_created:true,
    });
    const detailAfterBrief=await apiRequest('/crm/businesses/business-http',{token:await accessToken('owner-http@test.invalid')});
    const detailAfterBriefData=await detailAfterBrief.json() as {sources:{id:string;latest_lens_review_brief_json:string|null}[]};
    const persistedBrief=detailAfterBriefData.sources.find(item=>item.id===sourceId);
    expect(JSON.parse(persistedBrief?.latest_lens_review_brief_json||'{}')).toMatchObject({
      kind:'internal_lens_review_brief',
      source_id:sourceId,
    });
    const briefAudit=await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='lens_internal_review_brief_created' AND entity_id=?")
      .bind(sourceId).first<{count:number}>();

    const inspectionAudit=await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='lens_website_inspection' AND entity_id=?")
      .bind(sourceId).first<{count:number}>();
    const tasks=await db.prepare('SELECT COUNT(*) AS count FROM tasks').first<{count:number}>();
    const messages=await db.prepare('SELECT COUNT(*) AS count FROM messages').first<{count:number}>();
    const permissions=await db.prepare('SELECT COUNT(*) AS count FROM contact_permissions').first<{count:number}>();
    expect(inspectionAudit?.count).toBe(1);
    expect(briefAudit?.count).toBe(1);
    const scoreCountAfterBrief=await db.prepare("SELECT COUNT(*) AS count FROM lead_scores WHERE business_id='business-http'")
      .first<{count:number}>();
    const priorityAfterBrief=await db.prepare("SELECT priority FROM businesses WHERE id='business-http'")
      .first<{priority:string|null}>();
    expect(scoreCountAfterBrief?.count).toBe(scoreCountBeforeBrief?.count);
    expect(priorityAfterBrief?.priority).toBe(priorityBeforeBrief?.priority);
    await db.prepare("UPDATE sources SET status='rejected' WHERE id=?").bind(sourceId).run();
    const rejectedSourceBrief=await apiRequest(briefPath,{method:'POST',token:await accessToken('owner-http@test.invalid'),body:{}});
    expect(rejectedSourceBrief.status).toBe(409);
    expect(await rejectedSourceBrief.json()).toMatchObject({error:'SOURCE_REJECTED'});
    expect(tasks?.count).toBe(0);
    expect(messages?.count).toBe(0);
    expect(permissions?.count).toBe(0);
  });

  it('requires five evidence-backed factors before scoring a lead and never grants contact permission', async () => {
    const path = '/crm/businesses/business-http/score';
    const payload = {
      needFit: 100,
      businessPotential: 80,
      digitalGap: 70,
      contactability: 60,
      marketFit: 90,
      evidence: {
        needFit: 'Customer explicitly described a website and menu need.',
        businessPotential: 'Three branch locations are listed by the business.',
        digitalGap: 'Official site has no mobile menu page.',
        contactability: 'Business contact form is published online.',
        marketFit: 'Independent restaurant in Karachi fits the stated service niche.',
      },
    };

    const viewerAttempt = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('viewer-http@test.invalid'),
      body: payload,
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({ error: 'FORBIDDEN' });

    const invalidEvidence = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...payload, evidence: { ...payload.evidence, marketFit: 'unknown' } },
    });
    expect(invalidEvidence.status).toBe(400);
    expect(await invalidEvidence.json()).toMatchObject({ error: 'EVIDENCE_REQUIRED_FOR_EACH_SCORE_FACTOR' });

    const invalidFactor = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: { ...payload, contactability: 101 },
    });
    expect(invalidFactor.status).toBe(400);
    expect(await invalidFactor.json()).toMatchObject({ error: 'ALL_SCORE_FACTORS_MUST_BE_NUMBERS_FROM_0_TO_100' });

    const before = await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM lead_scores WHERE business_id='business-http') AS scores," +
      "(SELECT COUNT(*) FROM lead_events WHERE event_type='lead_scored' AND business_id='business-http') AS events," +
      "(SELECT COUNT(*) FROM audit_log WHERE action='lead_scored' AND entity_id='business-http') AS audits," +
      "(SELECT COUNT(*) FROM contact_permissions WHERE contact_id='contact-http') AS permissions",
    ).first<{scores:number;events:number;audits:number;permissions:number}>();

    const created = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: payload,
    });
    expect(created.status).toBe(201);
    const result = await created.json() as { score:number;priority:string;explanation:string };
    expect(result).toMatchObject({ score:82,priority:'high' });
    expect(result.explanation).toContain('Contactability is not marketing consent');

    const after = await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM lead_scores WHERE business_id='business-http') AS scores," +
      "(SELECT COUNT(*) FROM lead_events WHERE event_type='lead_scored' AND business_id='business-http') AS events," +
      "(SELECT COUNT(*) FROM audit_log WHERE action='lead_scored' AND entity_id='business-http') AS audits," +
      "(SELECT COUNT(*) FROM contact_permissions WHERE contact_id='contact-http') AS permissions",
    ).first<{scores:number;events:number;audits:number;permissions:number}>();
    expect(after).toEqual({
      scores:(before?.scores??0)+1,
      events:(before?.events??0)+1,
      audits:(before?.audits??0)+1,
      permissions:before?.permissions??0,
    });
    const business = await testDatabase.prepare('SELECT priority FROM businesses WHERE id=?')
      .bind('business-http').first<{priority:string}>();
    expect(business?.priority).toBe('high');
  });

  it('redacts payment and consent evidence by CRM role on business detail reads', async () => {
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO deals(id,business_id,proposal_id,status,value_minor,currency,paid_at,customer_acceptance_ref,payment_evidence_ref,verification_status,verified_by_member_id,verified_at,created_at) VALUES ('deal-private-http','business-http','proposal-http','won',4500000,'PKR','2026-12-19T05:00:00.000Z','customer-email-acceptance-evidence-ref','bank-transfer-owner-evidence-reference','verified','owner-http',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
      ),
      testDatabase.prepare(
        "INSERT INTO contact_permissions(id,contact_id,channel,purpose,evidence_ref,status) VALUES ('permission-private-http','contact-http','email','customer_requested_service_response','private-customer-consent-evidence-ref','granted')",
      ),
    ]);

    const ownerResponse = await apiRequest('/crm/businesses/business-http', {
      token: await accessToken('owner-http@test.invalid'),
    });
    expect(ownerResponse.status).toBe(200);
    const ownerData = await ownerResponse.json() as {
      deals: Array<Record<string, unknown>>;
      permissions: Array<Record<string, unknown>>;
    };
    expect(ownerData.deals).toContainEqual(expect.objectContaining({
      id: 'deal-private-http',
      customer_acceptance_ref: 'customer-email-acceptance-evidence-ref',
      payment_evidence_ref: 'bank-transfer-owner-evidence-reference',
      verified_by_member_id: 'owner-http',
    }));
    expect(ownerData.permissions).toContainEqual(expect.objectContaining({
      id: 'permission-private-http',
      evidence_ref: 'private-customer-consent-evidence-ref',
    }));

    const adminResponse = await apiRequest('/crm/businesses/business-http', {
      token: await accessToken('admin-http@test.invalid'),
    });
    expect(adminResponse.status).toBe(200);
    const adminData = await adminResponse.json() as {
      deals: Array<Record<string, unknown>>;
      permissions: Array<Record<string, unknown>>;
    };
    const adminDeal = adminData.deals.find(item => item.id === 'deal-private-http');
    expect(adminDeal).toMatchObject({
      status: 'won',
      value_minor: 4500000,
      verification_status: 'verified',
    });
    expect(adminDeal).not.toHaveProperty('customer_acceptance_ref');
    expect(adminDeal).not.toHaveProperty('payment_evidence_ref');
    expect(adminDeal).not.toHaveProperty('verified_by_member_id');
    const adminPermission = adminData.permissions.find(item => item.id === 'permission-private-http');
    expect(adminPermission).toMatchObject({ channel: 'email', status: 'granted' });
    expect(adminPermission).not.toHaveProperty('evidence_ref');

    const operatorResponse = await apiRequest('/crm/businesses/business-http', {
      token: await accessToken('operator-http@test.invalid'),
    });
    expect(operatorResponse.status).toBe(200);
    const operatorData = await operatorResponse.json() as {
      deals: Array<Record<string, unknown>>;
      permissions: Array<Record<string, unknown>>;
    };
    expect(operatorData.deals).toEqual([]);
    const operatorPermission = operatorData.permissions.find(item => item.id === 'permission-private-http');
    expect(operatorPermission).toMatchObject({ channel: 'email', status: 'granted' });
    expect(operatorPermission).not.toHaveProperty('evidence_ref');

    const viewerResponse = await apiRequest('/crm/businesses/business-http', {
      token: await accessToken('viewer-http@test.invalid'),
    });
    expect(viewerResponse.status).toBe(403);
    expect(await viewerResponse.json()).toMatchObject({ error: 'FORBIDDEN' });
  });

  it('records, lists and explicitly removes channel suppressions with Owner-only audited writes', async () => {
    const ownerToken=await accessToken('owner-http@test.invalid');
    const adminToken=await accessToken('admin-http@test.invalid');
    const operatorToken=await accessToken('operator-http@test.invalid');
    const createPath='/crm/contacts/contact-http/suppression';
    const invalidEvidence=await apiRequest(createPath,{
      method:'POST',token:ownerToken,body:{channel:'email',reason:'customer_opt_out',evidence_ref:'decision-maker@example.com'},
    });
    expect(invalidEvidence.status).toBe(400);
    expect(await invalidEvidence.json()).toMatchObject({error:'SAFE_SUPPRESSION_EVIDENCE_REFERENCE_REQUIRED'});

    const adminCreate=await apiRequest(createPath,{
      method:'POST',token:adminToken,body:{channel:'email',reason:'customer_opt_out',evidence_ref:'inbound-message:abc123'},
    });
    expect(adminCreate.status).toBe(403);
    expect(await adminCreate.json()).toMatchObject({error:'OWNER_REQUIRED'});

    const created=await apiRequest(createPath,{
      method:'POST',token:ownerToken,body:{channel:'email',reason:'customer_opt_out',evidence_ref:'inbound-message:abc123'},
    });
    expect(created.status).toBe(201);
    const createdBody=await created.json() as {success:boolean;duplicate:boolean;id:string;channel:string};
    expect(createdBody).toMatchObject({success:true,duplicate:false,channel:'email'});

    const duplicate=await apiRequest(createPath,{
      method:'POST',token:ownerToken,body:{channel:'email',reason:'customer_opt_out',evidence_ref:'inbound-message:abc123'},
    });
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toMatchObject({success:true,duplicate:true,id:createdBody.id});

    const operatorList=await apiRequest('/crm/suppressions',{token:operatorToken});
    expect(operatorList.status).toBe(403);
    const adminList=await apiRequest('/crm/suppressions',{token:adminToken});
    expect(adminList.status).toBe(200);
    const listBody=await adminList.json() as {suppressions:Array<Record<string,unknown>>};
    const row=listBody.suppressions.find(item=>item.id===createdBody.id);
    expect(row).toMatchObject({id:createdBody.id,channel:'email',reason:'customer_opt_out'});
    expect(JSON.stringify(row)).not.toContain('decision-maker@example.com');
    const auditAdded=await testDatabase.prepare(
      "SELECT COUNT(*) AS total FROM audit_log WHERE action='contact_suppression_added' AND entity_id=?",
    ).bind(createdBody.id).first<{total:number}>();
    expect(auditAdded?.total).toBe(1);

    const removeWithoutEvidence=await apiRequest('/crm/suppressions/'+createdBody.id,{
      method:'DELETE',token:ownerToken,body:{reason:'customer_reconsented'},
    });
    expect(removeWithoutEvidence.status).toBe(400);
    expect(await removeWithoutEvidence.json()).toMatchObject({error:'SAFE_SUPPRESSION_EVIDENCE_REFERENCE_REQUIRED'});
    const adminRemove=await apiRequest('/crm/suppressions/'+createdBody.id,{
      method:'DELETE',token:adminToken,body:{reason:'customer_reconsented',evidence_ref:'new-consent-reference:xyz789'},
    });
    expect(adminRemove.status).toBe(403);
    expect(await adminRemove.json()).toMatchObject({error:'OWNER_REQUIRED'});

    const removed=await apiRequest('/crm/suppressions/'+createdBody.id,{
      method:'DELETE',token:ownerToken,body:{reason:'customer_reconsented',evidence_ref:'new-consent-reference:xyz789'},
    });
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({success:true,removed:true,id:createdBody.id});
    const remaining=await testDatabase.prepare('SELECT COUNT(*) AS total FROM suppression_list WHERE id=?')
      .bind(createdBody.id).first<{total:number}>();
    expect(remaining?.total).toBe(0);
    const auditRemoved=await testDatabase.prepare(
      "SELECT COUNT(*) AS total FROM audit_log WHERE action='contact_suppression_removed' AND entity_id=?",
    ).bind(createdBody.id).first<{total:number}>();
    expect(auditRemoved?.total).toBe(1);
  });

  it('serializes concurrent suppression adds and removals into one audited state change', async () => {
    const contactId='contact-suppression-race-http';
    await testDatabase.prepare(
      "INSERT INTO contacts(id,business_id,display_name,role_title,business_email,business_phone,public_source_url) VALUES (?, 'business-http', 'Suppression Race Contact', 'Owner', 'suppression-race@example.test', NULL, 'https://business.example.com/contact')",
    ).bind(contactId).run();

    const ownerToken=await accessToken('owner-http@test.invalid');
    const createPath='/crm/contacts/'+contactId+'/suppression';
    const addBody={channel:'email',reason:'customer_opt_out',evidence_ref:'race-opt-out-source:abc123'};
    const concurrentAdds=await Promise.all([
      apiRequest(createPath,{method:'POST',token:ownerToken,body:addBody}),
      apiRequest(createPath,{method:'POST',token:ownerToken,body:addBody}),
    ]);
    expect(concurrentAdds.map(response=>response.status).sort()).toEqual([200,201]);

    const addBodies=await Promise.all(concurrentAdds.map(response=>response.json())) as Array<{
      success:boolean;duplicate:boolean;id:string;channel:string;
    }>;
    expect(addBodies.every(item=>item.success&&item.channel==='email')).toBe(true);
    expect(addBodies.filter(item=>item.duplicate===false)).toHaveLength(1);
    expect(addBodies[0].id).toBe(addBodies[1].id);
    const suppressionId=addBodies[0].id;

    const stored=await testDatabase.prepare(
      'SELECT COUNT(*) AS total FROM suppression_list WHERE id=?',
    ).bind(suppressionId).first<{total:number}>();
    const addAudit=await testDatabase.prepare(
      "SELECT COUNT(*) AS total FROM audit_log WHERE action='contact_suppression_added' AND entity_id=?",
    ).bind(suppressionId).first<{total:number}>();
    expect(stored?.total).toBe(1);
    expect(addAudit?.total).toBe(1);

    const removeBody={reason:'customer_reconsented',evidence_ref:'race-reconsent-source:xyz789'};
    const concurrentRemovals=await Promise.all([
      apiRequest('/crm/suppressions/'+suppressionId,{method:'DELETE',token:ownerToken,body:removeBody}),
      apiRequest('/crm/suppressions/'+suppressionId,{method:'DELETE',token:ownerToken,body:removeBody}),
    ]);
    const removalStatuses=concurrentRemovals.map(response=>response.status);
    expect(removalStatuses.filter(status=>status===200)).toHaveLength(1);
    expect(removalStatuses.every(status=>[200,404,409].includes(status))).toBe(true);

    const remaining=await testDatabase.prepare(
      'SELECT COUNT(*) AS total FROM suppression_list WHERE id=?',
    ).bind(suppressionId).first<{total:number}>();
    const removeAudit=await testDatabase.prepare(
      "SELECT COUNT(*) AS total FROM audit_log WHERE action='contact_suppression_removed' AND entity_id=?",
    ).bind(suppressionId).first<{total:number}>();
    expect(remaining?.total).toBe(0);
    expect(removeAudit?.total).toBe(1);
  });

  it('restricts inbound message reads and requires exact active permission before ECHO drafts', async () => {
    const inbound = await apiRequest('/crm/businesses/business-http/conversations/inbound', {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: {
        contact_id: 'contact-http',
        channel: 'email',
        language: 'en',
        body: 'Please send the website proposal outline by email.',
      },
    });
    expect(inbound.status).toBe(201);
    const saved = await inbound.json() as { message_id: string; conversation_id: string };

    for (const role of ['operator', 'viewer']) {
      const denied = await apiRequest('/crm/conversations', { token: await accessToken(role + '-http@test.invalid') });
      expect(denied.status, role).toBe(403);
      expect(await denied.json()).toMatchObject({ error: 'FORBIDDEN' });
    }

    const adminList = await apiRequest('/crm/conversations', { token: await accessToken('admin-http@test.invalid') });
    expect(adminList.status).toBe(200);
    const adminMessages = await adminList.json() as { messages: Array<{ message_id: string; body: string }> };
    expect(adminMessages.messages).toContainEqual(expect.objectContaining({
      message_id: saved.message_id,
      body: 'Please send the website proposal outline by email.',
    }));

    const echoPath = '/crm/messages/' + saved.message_id + '/echo-draft';
    const operatorDraft = await apiRequest(echoPath, { token: await accessToken('operator-http@test.invalid') });
    expect(operatorDraft.status).toBe(403);
    expect(await operatorDraft.json()).toMatchObject({ error: 'FORBIDDEN' });

    const noPermission = await apiRequest(echoPath, { token: await accessToken('owner-http@test.invalid') });
    expect(noPermission.status).toBe(403);
    expect(await noPermission.json()).toMatchObject({ error: 'EXPLICIT_RESPONSE_PERMISSION_REQUIRED' });

    const db = testDatabase;
    await db.prepare(
      "INSERT INTO contact_permissions(id,contact_id,channel,purpose,evidence_ref,status) VALUES ('echo-permission-http','contact-http','email','customer_requested_service_response','owner-reviewed-customer-email-consent-reference','granted')",
    ).run();

    const suppressionFingerprint=await createContactFingerprint({channel:'email',email:'decision-maker@example.com'});
    expect(suppressionFingerprint).toMatch(/^[0-9a-f]{64}$/);
    await db.prepare(
      "INSERT INTO suppression_list(id,contact_fingerprint,channel,reason) VALUES ('echo-suppression-http',?,'email','Customer opted out of email responses')",
    ).bind(suppressionFingerprint!).run();
    const storedSuppression=await db.prepare("SELECT contact_fingerprint FROM suppression_list WHERE id='echo-suppression-http'")
      .first<{contact_fingerprint:string}>();
    expect(storedSuppression?.contact_fingerprint).toBe(suppressionFingerprint);
    expect(storedSuppression?.contact_fingerprint).not.toContain('@');
    const suppressedDraft=await apiRequest(echoPath,{token:await accessToken('admin-http@test.invalid')});
    expect(suppressedDraft.status).toBe(403);
    expect(await suppressedDraft.json()).toMatchObject({error:'CONTACT_CHANNEL_SUPPRESSED',channel:'email'});
    await db.prepare("DELETE FROM suppression_list WHERE id='echo-suppression-http'").run();

    const draftResponse = await apiRequest(echoPath, { token: await accessToken('admin-http@test.invalid') });
    expect(draftResponse.status).toBe(200);
    const draft = await draftResponse.json() as {
      message_id: string;
      conversation_id: string;
      permission_purpose: string;
      draft: { status: string; send_enabled: boolean; body: string; notes: string[] };
    };
    expect(draft).toMatchObject({
      message_id: saved.message_id,
      conversation_id: saved.conversation_id,
      permission_purpose: 'customer_requested_service_response',
      draft: { status: 'internal_draft_only', send_enabled: false },
    });
    expect(draft.draft.body).toContain('Please send the website proposal outline by email.');
    expect(draft.draft.notes.join(' ')).toContain('No message is sent or queued.');

    await db.prepare("UPDATE contact_permissions SET revoked_at=CURRENT_TIMESTAMP,status='withdrawn' WHERE id='echo-permission-http'").run();
    const revokedPermissionDraft = await apiRequest(echoPath, { token: await accessToken('owner-http@test.invalid') });
    expect(revokedPermissionDraft.status).toBe(403);
    expect(await revokedPermissionDraft.json()).toMatchObject({ error: 'EXPLICIT_RESPONSE_PERMISSION_REQUIRED' });

    const outbound = await db.prepare("SELECT COUNT(*) AS count FROM messages WHERE conversation_id=? AND direction='outbound'")
      .bind(saved.conversation_id).first<{count:number}>();
    const tasks = await db.prepare('SELECT COUNT(*) AS count FROM tasks').first<{count:number}>();
    const permission = await db.prepare("SELECT status,revoked_at FROM contact_permissions WHERE id='echo-permission-http'")
      .first<{status:string;revoked_at:string|null}>();
    expect(outbound?.count).toBe(0);
    expect(tasks?.count).toBe(0);
    expect(permission?.status).toBe('withdrawn');
    expect(permission?.revoked_at).toBeTruthy();
  });

  it('rejects a cross-business contact link before preparing an ECHO draft', async () => {
    const db = testDatabase;
    await db.batch([
      db.prepare("INSERT INTO businesses(id,name,normalized_name,industry,pipeline_stage) VALUES ('business-foreign-http','Foreign Test Business','foreign test business','services','new')"),
      db.prepare("INSERT INTO contacts(id,business_id,display_name,role_title,business_email,business_phone,public_source_url) VALUES ('contact-foreign-http','business-foreign-http','Foreign Contact','Owner','foreign@example.test',NULL,'https://foreign.example.test/contact')"),
      db.prepare("INSERT INTO conversations(id,business_id,contact_id,channel,status,language) VALUES ('cross-business-conversation-http','business-http','contact-foreign-http','email','open','en')"),
      db.prepare("INSERT INTO messages(id,conversation_id,direction,body,approval_status) VALUES ('cross-business-message-http','cross-business-conversation-http','inbound','Please send details.','not_applicable')"),
      db.prepare("INSERT INTO contact_permissions(id,contact_id,channel,purpose,evidence_ref,status) VALUES ('cross-business-permission-http','contact-foreign-http','email','customer_requested_service_response','owner-reviewed-foreign-consent-reference','granted')"),
    ]);

    const response = await apiRequest('/crm/messages/cross-business-message-http/echo-draft', {
      token: await accessToken('owner-http@test.invalid'),
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: 'CONTACT_BUSINESS_MISMATCH' });

    const conversationList = await apiRequest('/crm/conversations', {
      token: await accessToken('owner-http@test.invalid'),
    });
    expect(conversationList.status).toBe(200);
    const listed = await conversationList.json() as { messages: Array<{ message_id: string; contact_name: string | null }> };
    expect(listed.messages).toContainEqual(expect.objectContaining({
      message_id: 'cross-business-message-http',
      contact_name: null,
    }));

    const outbound = await db.prepare("SELECT COUNT(*) AS count FROM messages WHERE conversation_id='cross-business-conversation-http' AND direction='outbound'")
      .first<{count:number}>();
    expect(outbound?.count).toBe(0);
  });


  it('requires an unexpired ECHO permission, latest inbound message and an open conversation', async () => {
    const db=testDatabase;
    const ownerToken=await accessToken('owner-http@test.invalid');
    const inbound=await apiRequest('/crm/businesses/business-http/conversations/inbound',{
      method:'POST',
      token:await accessToken('operator-http@test.invalid'),
      body:{
        contact_id:'contact-http',
        channel:'email',
        language:'en',
        body:'Please share the service outline.',
      },
    });
    expect(inbound.status).toBe(201);
    const saved=await inbound.json() as {message_id:string;conversation_id:string};
    const originalPath='/crm/messages/'+saved.message_id+'/echo-draft';

    await db.prepare(
      "INSERT INTO contact_permissions(id,contact_id,channel,purpose,evidence_ref,status,expires_at) VALUES ('echo-expiry-http','contact-http','email','customer_requested_service_response','owner-reviewed-expiring-consent-reference','granted','2000-01-01T00:00:00.000Z')",
    ).run();
    const expired=await apiRequest(originalPath,{token:ownerToken});
    expect(expired.status).toBe(403);
    expect(await expired.json()).toMatchObject({error:'EXPLICIT_RESPONSE_PERMISSION_REQUIRED'});

    await db.prepare(
      "UPDATE contact_permissions SET expires_at='2999-12-31T23:59:59.000Z' WHERE id='echo-expiry-http'",
    ).run();
    await db.prepare(
      "INSERT INTO messages(id,conversation_id,direction,body,approval_status,created_at) VALUES ('echo-latest-inbound-http',?,'inbound','A newer customer request.','not_applicable','2999-12-31T23:59:59.000Z')",
    ).bind(saved.conversation_id).run();

    const stale=await apiRequest(originalPath,{token:ownerToken});
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({error:'LATEST_INBOUND_MESSAGE_REQUIRED'});

    const latestPath='/crm/messages/echo-latest-inbound-http/echo-draft';
    await db.prepare("UPDATE conversations SET status='closed' WHERE id=?").bind(saved.conversation_id).run();
    const closed=await apiRequest(latestPath,{token:ownerToken});
    expect(closed.status).toBe(409);
    expect(await closed.json()).toMatchObject({error:'CONVERSATION_NOT_OPEN'});

    await db.prepare("UPDATE conversations SET status='open' WHERE id=?").bind(saved.conversation_id).run();
    const current=await apiRequest(latestPath,{token:ownerToken});
    expect(current.status).toBe(200);
    expect(await current.json()).toMatchObject({
      message_id:'echo-latest-inbound-http',
      conversation_id:saved.conversation_id,
      draft:{status:'internal_draft_only',send_enabled:false},
    });

    const outbound=await db.prepare(
      "SELECT COUNT(*) AS count FROM messages WHERE conversation_id=? AND direction='outbound'",
    ).bind(saved.conversation_id).first<{count:number}>();
    const taskCount=await db.prepare('SELECT COUNT(*) AS count FROM tasks').first<{count:number}>();
    expect(outbound?.count).toBe(0);
    expect(taskCount?.count).toBe(0);
  });

  it('records inbound customer messages verbatim without replying, notifying or creating consent', async () => {
    const path = '/crm/businesses/business-http/conversations/inbound';
    const body = {
      contact_id: 'contact-http',
      channel: 'whatsapp',
      language: 'en',
      body: 'Assalam-o-Alaikum, please share the website proposal details.',
    };

    const viewerAttempt = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('viewer-http@test.invalid'),
      body,
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({ error: 'FORBIDDEN' });

    const adminRecord = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body,
    });
    expect(adminRecord.status).toBe(201);
    const recorded = await adminRecord.json() as {
      conversation_id: string;
      message_id: string;
      direction: string;
      message_sent: boolean;
      customer_notified: boolean;
      handover: { customer_message_verbatim: string; handover_status: string; next_action: string; limitations: string[] };
    };
    expect(recorded).toMatchObject({
      direction: 'inbound',
      message_sent: false,
      customer_notified: false,
      handover: {
        customer_message_verbatim: body.body,
        handover_status: 'owner_review_required',
      },
    });
    expect(recorded.handover.next_action).toContain('human owner or assigned operator');
    expect(recorded.handover.limitations.join(' ')).toContain('No reply, notification, task, consent or sales commitment is created.');

    const db = testDatabase;
    const conversation = await db.prepare('SELECT business_id,contact_id,channel,status,language FROM conversations WHERE id=?')
      .bind(recorded.conversation_id).first<{business_id:string;contact_id:string;channel:string;status:string;language:string}>();
    const message = await db.prepare('SELECT direction,body,approval_status FROM messages WHERE id=?')
      .bind(recorded.message_id).first<{direction:string;body:string;approval_status:string}>();
    const messageCount = await db.prepare('SELECT COUNT(*) AS count FROM messages WHERE conversation_id=?')
      .bind(recorded.conversation_id).first<{count:number}>();
    const permissions = await db.prepare('SELECT COUNT(*) AS count FROM contact_permissions WHERE contact_id=?')
      .bind('contact-http').first<{count:number}>();
    const tasks = await db.prepare('SELECT COUNT(*) AS count FROM tasks').first<{count:number}>();
    const events = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='inbound_conversation_recorded'")
      .first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='inbound_conversation_recorded' AND entity_id=?")
      .bind(recorded.conversation_id).first<{count:number}>();

    expect(conversation).toEqual({
      business_id: 'business-http',
      contact_id: 'contact-http',
      channel: 'whatsapp',
      status: 'open',
      language: 'en',
    });
    expect(message).toEqual({
      direction: 'inbound',
      body: body.body,
      approval_status: 'not_applicable',
    });
    expect(messageCount?.count).toBe(1);
    expect(permissions?.count).toBe(0);
    expect(tasks?.count).toBe(0);
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
  });

  it('allows operator contact capture but never infers channel permission from contact details', async () => {
    const path = '/crm/businesses/business-http/contacts';
    const body = {
      display_name: 'New Restaurant Decision Maker',
      role_title: 'Owner',
      business_email: 'new-owner@example.test',
      public_source_url: 'https://business.example.test/team',
    };

    const viewerAttempt = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('viewer-http@test.invalid'),
      body,
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({ error: 'FORBIDDEN' });

    const credentialUrlAttempt = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body: {
        ...body,
        public_source_url: 'https://source-user:secret@business.example.test/team',
      },
    });
    expect(credentialUrlAttempt.status).toBe(400);
    expect(await credentialUrlAttempt.json()).toMatchObject({ error: 'SOURCE_URL_MUST_BE_HTTPS' });
    const contactsAfterRejectedUrl = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM contacts WHERE business_id='business-http' AND business_email='new-owner@example.test'",
    ).first<{count:number}>();
    const contactEventsAfterRejectedUrl = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='contact_added'",
    ).first<{count:number}>();
    const contactAuditsAfterRejectedUrl = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='contact_added'",
    ).first<{count:number}>();
    expect(contactsAfterRejectedUrl?.count).toBe(0);
    expect(contactEventsAfterRejectedUrl?.count).toBe(0);
    expect(contactAuditsAfterRejectedUrl?.count).toBe(0);

    const operatorCreate = await apiRequest(path, {
      method: 'POST',
      token: await accessToken('operator-http@test.invalid'),
      body,
    });
    expect(operatorCreate.status).toBe(201);
    const created = await operatorCreate.json() as { id: string; business_id: string; contact_permission: string };
    expect(created).toMatchObject({
      business_id: 'business-http',
      contact_permission: 'unknown',
    });

    const db = testDatabase;
    const contact = await db.prepare('SELECT business_email,business_phone,public_source_url FROM contacts WHERE id=?')
      .bind(created.id).first<{business_email:string;business_phone:string|null;public_source_url:string}>();
    const permissions = await db.prepare('SELECT COUNT(*) AS count FROM contact_permissions WHERE contact_id=?')
      .bind(created.id).first<{count:number}>();
    const events = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='contact_added'")
      .first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='contact_added' AND entity_id=?")
      .bind(created.id).first<{count:number}>();

    expect(contact).toMatchObject({
      business_email: 'new-owner@example.test',
      business_phone: null,
      public_source_url: 'https://business.example.test/team',
    });
    expect(permissions?.count).toBe(0);
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
  });

  it('records channel-specific permission and atomically audits owner grants and admin withdrawals', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const permissionPath = '/crm/contacts/contact-http/permissions';
    const permissionBody = {
      channel: 'email',
      purpose: 'one-time follow-up about the requested website proposal',
      evidence_ref: 'customer-confirmed-email-consent-2026-12-19',
      owner_confirmed_explicit_permission: true,
    };

    const adminGrant = await apiRequest(permissionPath, {
      method: 'POST',
      token: await accessToken('admin-http@test.invalid'),
      body: permissionBody,
    });
    expect(adminGrant.status).toBe(403);
    expect(await adminGrant.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const missingAttestation = await apiRequest(permissionPath, {
      method: 'POST',
      token: ownerToken,
      body: { ...permissionBody, owner_confirmed_explicit_permission: false },
    });
    expect(missingAttestation.status).toBe(400);
    expect(await missingAttestation.json()).toMatchObject({ error: 'OWNER_PERMISSION_ATTESTATION_REQUIRED' });

    const channelMismatch = await apiRequest(permissionPath, {
      method: 'POST',
      token: ownerToken,
      body: { ...permissionBody, channel: 'whatsapp' },
    });
    expect(channelMismatch.status).toBe(400);
    expect(await channelMismatch.json()).toMatchObject({ error: 'CONTACT_HAS_NO_PHONE_FOR_THIS_CHANNEL' });

    const [grantOne, grantTwo] = await Promise.all([
      apiRequest(permissionPath, { method: 'POST', token: ownerToken, body: permissionBody }),
      apiRequest(permissionPath, { method: 'POST', token: ownerToken, body: permissionBody }),
    ]);
    expect([grantOne.status, grantTwo.status].sort()).toEqual([201, 409]);
    const granted = grantOne.status === 201 ? grantOne : grantTwo;
    const duplicate = grantOne.status === 409 ? grantOne : grantTwo;
    const record = await granted.json() as { id: string; status: string };
    expect(record.status).toBe('granted');
    expect(await duplicate.json()).toMatchObject({ error: 'CURRENT_PERMISSION_ALREADY_RECORDED' });

    const withdrawalPath = permissionPath + '/' + record.id + '/withdraw';
    const viewerWithdrawal = await apiRequest(withdrawalPath, {
      method: 'PATCH',
      token: await accessToken('viewer-http@test.invalid'),
      body: {},
    });
    expect(viewerWithdrawal.status).toBe(403);
    expect(await viewerWithdrawal.json()).toMatchObject({ error: 'FORBIDDEN' });

    const adminToken = await accessToken('admin-http@test.invalid');
    const [withdrawOne, withdrawTwo] = await Promise.all([
      apiRequest(withdrawalPath, { method: 'PATCH', token: adminToken, body: {} }),
      apiRequest(withdrawalPath, { method: 'PATCH', token: adminToken, body: {} }),
    ]);
    expect([withdrawOne.status, withdrawTwo.status].sort()).toEqual([200, 409]);
    const adminWithdrawal = withdrawOne.status === 200 ? withdrawOne : withdrawTwo;
    const repeatedWithdrawal = withdrawOne.status === 409 ? withdrawOne : withdrawTwo;
    expect(await adminWithdrawal.json()).toMatchObject({ success: true });
    expect(await repeatedWithdrawal.json()).toMatchObject({ error: 'PERMISSION_ALREADY_WITHDRAWN' });

    const db = testDatabase;
    const permission = await db.prepare('SELECT channel,purpose,status,revoked_at FROM contact_permissions WHERE id=?')
      .bind(record.id).first<{channel:string;purpose:string;status:string;revoked_at:string|null}>();
    const recordedEvents = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='permission_evidence_recorded'")
      .first<{count:number}>();
    const withdrawnEvents = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='permission_withdrawn'")
      .first<{count:number}>();
    const recordedAudits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='contact_permission_recorded'")
      .first<{count:number}>();
    const withdrawnAudits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='contact_permission_withdrawn'")
      .first<{count:number}>();

    expect(permission).toMatchObject({
      channel: 'email',
      purpose: permissionBody.purpose,
      status: 'withdrawn',
    });
    expect(permission?.revoked_at).toBeTruthy();
    expect(recordedEvents?.count).toBe(1);
    expect(withdrawnEvents?.count).toBe(1);
    expect(recordedAudits?.count).toBe(1);
    expect(withdrawnAudits?.count).toBe(1);
  });

  it('rejects unsafe integer package prices on both creation and update', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const unsafePrice = Number.MAX_SAFE_INTEGER + 1;

    const create = await apiRequest('/services/service-http/packages', {
      method: 'POST',
      token: ownerToken,
      body: {
        name: 'Unsafe precision package',
        price_minor: unsafePrice,
        currency: 'PKR',
      },
    });
    expect(create.status).toBe(400);
    expect(await create.json()).toMatchObject({ error: 'VALID_PACKAGE_PRICE_REQUIRED' });

    const update = await apiRequest('/service-packages/package-http', {
      method: 'PATCH',
      token: ownerToken,
      body: { price_minor: unsafePrice },
    });
    expect(update.status).toBe(400);
    expect(await update.json()).toMatchObject({ error: 'INVALID_PACKAGE_PRICE' });

    const packageRecord = await testDatabase.prepare(
      "SELECT price_minor FROM service_packages WHERE id='package-http'",
    ).first<{price_minor: number}>();
    const unsafePackages = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM service_packages WHERE name='Unsafe precision package'",
    ).first<{count: number}>();
    expect(packageRecord?.price_minor).toBe(4500000);
    expect(unsafePackages?.count).toBe(0);
  });

  it('fails closed when a stored proposal or deal amount exceeds safe integer precision', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    await testDatabase.prepare(
      "UPDATE proposals SET total_minor=9007199254740992 WHERE id='proposal-http'",
    ).run();

    const invalidProposal = await acceptProposal(ownerToken);
    expect(invalidProposal.status).toBe(409);
    expect(await invalidProposal.json()).toMatchObject({ error: 'APPROVED_PROPOSAL_VALUE_INVALID' });
    const dealsBefore = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM deals WHERE proposal_id='proposal-http'",
    ).first<{count: number}>();
    expect(dealsBefore?.count).toBe(0);

    await testDatabase.prepare(
      "UPDATE proposals SET total_minor=4500000 WHERE id='proposal-http'",
    ).run();
    const accepted = await acceptProposal(ownerToken);
    expect(accepted.status).toBe(201);
    const created = await accepted.json() as {id: string};

    await testDatabase.prepare(
      'UPDATE deals SET value_minor=9007199254740992 WHERE id=?',
    ).bind(created.id).run();
    const verify = await apiRequest('/crm/deals/' + created.id + '/verify-payment', {
      method: 'POST',
      token: ownerToken,
      body: {
        payment_evidence_ref: 'bank-statement-unsafe-amount-reference',
        paid_at: '2026-12-18T10:00:00.000Z',
        owner_confirmed_payment_cleared: true,
      },
    });
    expect(verify.status).toBe(409);
    expect(await verify.json()).toMatchObject({ error: 'DEAL_VALUE_INVALID' });

    const deal = await testDatabase.prepare(
      'SELECT status,verification_status FROM deals WHERE id=?',
    ).bind(created.id).first<{status: string; verification_status: string}>();
    expect(deal).toEqual({status: 'pending_payment', verification_status: 'unverified'});
  });

  it('serializes simultaneous internal proposal approvals into one approval event and audit trail', async () => {
    await testDatabase.prepare(
      "UPDATE proposals SET status='draft',discovery_record_id='discovery-http',service_package_id='package-http',proposal_title='Restaurant Website Proposal',valid_until='2027-01-05' WHERE id='proposal-http'",
    ).run();

    const ownerToken = await accessToken('owner-http@test.invalid');
    const approvalBody = {
      tax_treatment_note: 'SRB written classification advice reviewed on 2026-12-16; treatment recorded for the exact listed service scope and supply period.',
      tax_evidence_ref: 'https://www.srb.gos.pk/srb/acts-rules-amendments/',
      tax_evidence_reviewed: true,
      approval_note: 'Owner reviewed the exact customer-requested scope, package price, exclusions and tax evidence.',
    };
    const path = '/proposals/proposal-http/approve';
    const [first, second] = await Promise.all([
      apiRequest(path, { method: 'POST', token: ownerToken, body: approvalBody }),
      apiRequest(path, { method: 'POST', token: ownerToken, body: approvalBody }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 409]);
    const successful = first.status === 200 ? first : second;
    expect(await successful.json()).toMatchObject({
      success: true,
      status: 'approved',
      internal_only: true,
      message_sent: false,
      customer_notified: false,
    });
    const rejected = first.status === 409 ? first : second;
    expect(['PROPOSAL_NOT_DRAFT', 'PROPOSAL_APPROVAL_RACE']).toContain(
      (await rejected.json() as { error: string }).error,
    );

    const proposal = await testDatabase.prepare(
      'SELECT status,tax_treatment_note,tax_evidence_ref,approved_by_member_id,approval_note,internal_only FROM proposals WHERE id=?',
    ).bind('proposal-http').first<{
      status: string;
      tax_treatment_note: string;
      tax_evidence_ref: string;
      approved_by_member_id: string;
      approval_note: string;
      internal_only: number;
    }>();
    const events = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='proposal_approved_internally' AND json_extract(payload_json,'$.proposal_id')=?",
    ).bind('proposal-http').first<{count: number}>();
    const audits = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='proposal_approved_internally' AND entity_id=?",
    ).bind('proposal-http').first<{count: number}>();

    expect(proposal).toMatchObject({
      status: 'approved',
      tax_treatment_note: approvalBody.tax_treatment_note,
      tax_evidence_ref: approvalBody.tax_evidence_ref,
      approved_by_member_id: 'owner-http',
      approval_note: approvalBody.approval_note,
      internal_only: 1,
    });
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
  });

  it('serializes simultaneous HTTP acceptance requests into one deal and one audit trail', async () => {
    const token = await accessToken('owner-http@test.invalid');
    const [first, second] = await Promise.all([acceptProposal(token), acceptProposal(token)]);
    expect([first.status, second.status].sort()).toEqual([201, 409]);

    const db = testDatabase;
    const deals = await db.prepare("SELECT COUNT(*) AS count FROM deals WHERE proposal_id='proposal-http' AND status='pending_payment'").first<{count:number}>();
    const events = await db.prepare("SELECT COUNT(*) AS count FROM lead_events WHERE event_type='customer_acceptance_recorded'").first<{count:number}>();
    const audits = await db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='deal_acceptance_recorded'").first<{count:number}>();
    const deal = await db.prepare("SELECT value_minor,currency,status FROM deals WHERE proposal_id='proposal-http'").first<{value_minor:number;currency:string;status:string}>();

    expect(deals?.count).toBe(1);
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
    expect(deal).toEqual({ value_minor: 4500000, currency: 'PKR', status: 'pending_payment' });
  });

  it('blocks new acceptance when a legacy open deal already references the proposal', async () => {
    await testDatabase.prepare(
      "INSERT INTO deals(id,business_id,proposal_id,status,value_minor,currency) VALUES ('legacy-open-deal-http','business-http','proposal-http','open',4500000,'PKR')",
    ).run();

    const response = await acceptProposal(await accessToken('owner-http@test.invalid'));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: 'PROPOSAL_NOT_AVAILABLE_FOR_ACCEPTANCE' });

    const deals = await testDatabase.prepare(
      "SELECT id,status FROM deals WHERE proposal_id='proposal-http' ORDER BY id",
    ).all<{id:string;status:string}>();
    const events = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='customer_acceptance_recorded'",
    ).first<{count:number}>();
    const audits = await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='deal_acceptance_recorded'",
    ).first<{count:number}>();

    expect(deals.results).toEqual([{ id: 'legacy-open-deal-http', status: 'open' }]);
    expect(events?.count).toBe(0);
    expect(audits?.count).toBe(0);
  });

  it('blocks every non-owner workspace role from payment verification and requires the owner cleared-funds attestation', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const accepted = await acceptProposal(ownerToken);
    expect(accepted.status).toBe(201);
    const created = await accepted.json() as { id: string };

    const adminDealList = await apiRequest('/crm/businesses/business-http/deals', {
      token: await accessToken('admin-http@test.invalid'),
    });
    expect(adminDealList.status).toBe(403);
    expect(await adminDealList.json()).toMatchObject({ error: 'OWNER_REQUIRED' });

    const ownerDealList = await apiRequest('/crm/businesses/business-http/deals', { token: ownerToken });
    expect(ownerDealList.status).toBe(200);
    const ownerDealBody = await ownerDealList.json() as { deals: Array<{ id: string; status: string; verification_status: string }> };
    expect(ownerDealBody.deals).toContainEqual(expect.objectContaining({
      id: created.id,
      status: 'pending_payment',
      verification_status: 'unverified',
    }));

    const paymentBody = {
      payment_evidence_ref: 'bank-statement-entry-http-test-2026-12-18',
      paid_at: '2026-12-18T10:00:00.000Z',
      owner_confirmed_payment_cleared: true,
    };
    for (const role of ['admin', 'operator', 'viewer']) {
      const attempt = await apiRequest('/crm/deals/' + created.id + '/verify-payment', {
        method: 'POST',
        token: await accessToken(role + '-http@test.invalid'),
        body: paymentBody,
      });
      expect(attempt.status, role).toBe(403);
      expect(await attempt.json()).toMatchObject({ error: 'OWNER_REQUIRED' });
    }

    const invalidEvidence = await apiRequest('/crm/deals/' + created.id + '/verify-payment', {
      method: 'POST',
      token: ownerToken,
      body: { ...paymentBody, payment_evidence_ref: 'short' },
    });
    expect(invalidEvidence.status).toBe(400);
    expect(await invalidEvidence.json()).toMatchObject({ error: 'PAYMENT_EVIDENCE_REQUIRED' });

    const futurePayment = await apiRequest('/crm/deals/' + created.id + '/verify-payment', {
      method: 'POST',
      token: ownerToken,
      body: { ...paymentBody, paid_at: '2099-01-01T00:00:00.000Z' },
    });
    expect(futurePayment.status).toBe(400);
    expect(await futurePayment.json()).toMatchObject({ error: 'SALE_VERIFICATION_INCOMPLETE' });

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

    const db = testDatabase;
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

  it('serializes simultaneous payment verification requests into one Won sale and one audit trail', async () => {
    const ownerToken=await accessToken('owner-http@test.invalid');
    const accepted=await acceptProposal(ownerToken);
    expect(accepted.status).toBe(201);
    const created=await accepted.json() as {id:string};

    const paymentBody={
      payment_evidence_ref:'owner-bank-statement-entry-concurrent-http',
      paid_at:'2026-12-18T10:00:00.000Z',
      owner_confirmed_payment_cleared:true,
    };
    const path='/crm/deals/'+created.id+'/verify-payment';
    const [first,second]=await Promise.all([
      apiRequest(path,{method:'POST',token:ownerToken,body:paymentBody}),
      apiRequest(path,{method:'POST',token:ownerToken,body:paymentBody}),
    ]);
    expect([first.status,second.status].sort()).toEqual([200,409]);
    const successful=first.status===200?first:second;
    expect(await successful.json()).toMatchObject({
      success:true,status:'won',verification_status:'verified',
      value_minor:4500000,currency:'PKR',paid_at:'2026-12-18T10:00:00.000Z',
    });
    const rejected=first.status===409?first:second;
    expect(['DEAL_ALREADY_VERIFIED','DEAL_ALREADY_VERIFIED_OR_NOT_PENDING']).toContain((await rejected.json() as {error:string}).error);

    const db=testDatabase;
    const deal=await db.prepare(
      'SELECT status,verification_status,payment_evidence_ref,verified_by_member_id FROM deals WHERE id=?',
    ).bind(created.id).first<{status:string;verification_status:string;payment_evidence_ref:string;verified_by_member_id:string}>();
    const events=await db.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE event_type='sale_payment_verified' AND json_extract(payload_json,'$.deal_id')=?",
    ).bind(created.id).first<{count:number}>();
    const audits=await db.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='sale_payment_verified' AND entity_id=?",
    ).bind(created.id).first<{count:number}>();
    const wonEvents=await db.prepare(
      "SELECT COUNT(*) AS count FROM lead_events WHERE business_id='business-http' AND event_type='sale_payment_verified'",
    ).first<{count:number}>();

    expect(deal).toEqual({
      status:'won',
      verification_status:'verified',
      payment_evidence_ref:paymentBody.payment_evidence_ref,
      verified_by_member_id:'owner-http',
    });
    expect(events?.count).toBe(1);
    expect(audits?.count).toBe(1);
    expect(wonEvents?.count).toBe(1);
    const business=await db.prepare('SELECT pipeline_stage FROM businesses WHERE id=?')
      .bind('business-http').first<{pipeline_stage:string}>();
    expect(business?.pipeline_stage).toBe('won');
  });

  it('serves CLOSER summaries only to CRM roles and fails closed when discovery is absent', async () => {
    const ownerToken = await accessToken('owner-http@test.invalid');
    const summary = await apiRequest('/crm/businesses/business-http/closer-summary', { token: ownerToken });
    expect(summary.status).toBe(200);
    expect(await summary.json()).toMatchObject({
      business: { id: 'business-http', name: 'HTTP Test Business' },
      summary: {
        basis: 'recorded_customer_discovery',
        interaction_date: '2026-12-19',
        qualification: 'discovery_recorded',
        recorded_facts: {
          decision_maker_status: 'confirmed',
          interest_level: 'high',
          proposal_requested: true,
          proposal_request_evidence: 'Customer explicitly requested written proposal during owner meeting.',
        },
        limitations: expect.arrayContaining([
          'Internal guidance only; it does not contact customers, create tasks, send messages or create proposals.',
          'A proposal request is not general marketing consent.',
        ]),
      },
    });

    for (const role of ['admin', 'operator']) {
      const allowed = await apiRequest('/crm/businesses/business-http/closer-summary', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(allowed.status, role).toBe(200);
    }
    const forbidden = await apiRequest('/crm/businesses/business-http/closer-summary', {
      token: await accessToken('viewer-http@test.invalid'),
    });
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toMatchObject({ error: 'FORBIDDEN' });

    await testDatabase.prepare(
      "INSERT INTO businesses(id,name,normalized_name,industry,pipeline_stage) VALUES ('business-no-discovery-http','No Discovery Business','no discovery business','services','new')",
    ).run();
    const missing = await apiRequest('/crm/businesses/business-no-discovery-http/closer-summary', {
      token: ownerToken,
    });
    expect(missing.status).toBe(409);
    expect(await missing.json()).toMatchObject({ error: 'DISCOVERY_REQUIRED' });

    const events = await testDatabase.prepare('SELECT COUNT(*) AS count FROM lead_events')
      .first<{count:number}>();
    const audits = await testDatabase.prepare('SELECT COUNT(*) AS count FROM audit_log')
      .first<{count:number}>();
    expect(events?.count).toBe(0);
    expect(audits?.count).toBe(0);
  });

  it('serves PULSE reminders by role using only the latest discovery per business and performs no writes', async () => {
    const todayParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date());
    const today = todayParts.find(part => part.type === 'year')!.value + '-' +
      todayParts.find(part => part.type === 'month')!.value + '-' +
      todayParts.find(part => part.type === 'day')!.value;
    const shiftedDate = (days: number) => {
      const date = new Date(today + 'T00:00:00.000Z');
      date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    };

    await testDatabase.prepare("UPDATE discovery_records SET follow_up_on=? WHERE id='discovery-http'")
      .bind(shiftedDate(-1)).run();
    await testDatabase.prepare(
      "INSERT INTO businesses(id,name,normalized_name,industry,pipeline_stage) VALUES ('business-pulse-http','Pulse Latest Discovery','pulse latest discovery','services','new'),('business-pulse-today-http','Pulse Due Today','pulse due today','services','new')",
    ).run();
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO discovery_records(id,business_id,recorded_by_member_id,interaction_date,interaction_type,decision_maker_status,interest_level,confirmed_need,requested_scope,proposal_requested,proposal_request_evidence,next_step,follow_up_on) VALUES ('pulse-old-http','business-pulse-http','owner-http',?,'in_person','confirmed','medium','Older recorded need','Older scope',0,'','Older next step',?)",
      ).bind(shiftedDate(-3), shiftedDate(7)),
      testDatabase.prepare(
        "INSERT INTO discovery_records(id,business_id,recorded_by_member_id,interaction_date,interaction_type,decision_maker_status,interest_level,confirmed_need,requested_scope,proposal_requested,proposal_request_evidence,next_step,follow_up_on) VALUES ('pulse-new-http','business-pulse-http','owner-http',?,'in_person','confirmed','high','Latest recorded need','Latest requested scope',0,'','Latest agreed next step',?)",
      ).bind(shiftedDate(-2), shiftedDate(2)),
      testDatabase.prepare(
        "INSERT INTO discovery_records(id,business_id,recorded_by_member_id,interaction_date,interaction_type,decision_maker_status,interest_level,confirmed_need,requested_scope,proposal_requested,proposal_request_evidence,next_step,follow_up_on) VALUES ('pulse-today-http','business-pulse-today-http','owner-http',?,'phone_call','confirmed','medium','Due today need','Due today scope',0,'','Agreed follow-up today',?)",
      ).bind(shiftedDate(-1), today),
    ]);

    await testDatabase.prepare(
      "INSERT INTO businesses(id,name,normalized_name,industry,pipeline_stage) VALUES ('business-pulse-tie-http','Pulse Timestamp Tie','pulse timestamp tie','services','new')",
    ).run();
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO discovery_records(id,business_id,recorded_by_member_id,interaction_date,interaction_type,decision_maker_status,interest_level,confirmed_need,requested_scope,proposal_requested,proposal_request_evidence,next_step,follow_up_on,created_at) VALUES ('pulse-tie-a-http','business-pulse-tie-http','owner-http',?,'in_person','confirmed','medium','First tie need','First tie scope',0,'','Earlier stable ID',?,?)",
      ).bind(shiftedDate(-1),shiftedDate(3),'2026-12-21T00:00:00.000Z'),
      testDatabase.prepare(
        "INSERT INTO discovery_records(id,business_id,recorded_by_member_id,interaction_date,interaction_type,decision_maker_status,interest_level,confirmed_need,requested_scope,proposal_requested,proposal_request_evidence,next_step,follow_up_on,created_at) VALUES ('pulse-tie-z-http','business-pulse-tie-http','owner-http',?,'in_person','confirmed','medium','Second tie need','Second tie scope',0,'','Selected by stable ID',?,?)",
      ).bind(shiftedDate(-1),shiftedDate(3),'2026-12-21T00:00:00.000Z'),
    ]);

    const beforeEvents = await testDatabase.prepare('SELECT COUNT(*) AS count FROM lead_events')
      .first<{count:number}>();
    const beforeAudits = await testDatabase.prepare('SELECT COUNT(*) AS count FROM audit_log')
      .first<{count:number}>();

    for (const role of ['owner', 'admin', 'operator']) {
      const response = await apiRequest('/agents/pulse/reminders', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(response.status, role).toBe(200);
      const body = await response.json() as {
        report: {
          as_of: string;
          total: number;
          overdue: number;
          due_today: number;
          upcoming: number;
          reminders: Array<{discovery_record_id:string;business_id:string;status:string}>;
          notes: string[];
        };
      };
      expect(body.report.as_of).toBe(today);
      expect(body.report.total).toBe(4);
      expect(body.report.overdue).toBe(1);
      expect(body.report.due_today).toBe(1);
      expect(body.report.upcoming).toBe(2);
      expect(body.report.reminders).toContainEqual(expect.objectContaining({
        discovery_record_id: 'discovery-http',
        business_id: 'business-http',
        status: 'overdue',
      }));
      expect(body.report.reminders).toContainEqual(expect.objectContaining({
        discovery_record_id: 'pulse-new-http',
        business_id: 'business-pulse-http',
        status: 'upcoming',
      }));
      expect(body.report.reminders).toContainEqual(expect.objectContaining({
        discovery_record_id: 'pulse-today-http',
        business_id: 'business-pulse-today-http',
        status: 'due_today',
      }));
      expect(body.report.reminders).toContainEqual(expect.objectContaining({
        discovery_record_id: 'pulse-tie-z-http',
        business_id: 'business-pulse-tie-http',
        status: 'upcoming',
      }));
      expect(body.report.reminders.some(item => item.discovery_record_id === 'pulse-old-http')).toBe(false);
      expect(body.report.reminders.some(item => item.discovery_record_id === 'pulse-tie-a-http')).toBe(false);
      expect(body.report.notes).toContain(
        'This report creates no additional reminder or task and no customer is contacted or notified.',
      );
    }

    const forbidden = await apiRequest('/agents/pulse/reminders', {
      token: await accessToken('viewer-http@test.invalid'),
    });
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toMatchObject({ error: 'FORBIDDEN' });

    const afterEvents = await testDatabase.prepare('SELECT COUNT(*) AS count FROM lead_events')
      .first<{count:number}>();
    const afterAudits = await testDatabase.prepare('SELECT COUNT(*) AS count FROM audit_log')
      .first<{count:number}>();
    expect(afterEvents?.count).toBe(beforeEvents?.count);
    expect(afterAudits?.count).toBe(beforeAudits?.count);
  });

  it('restricts dashboard analytics and BEACON to Owner/Admin and counts only owner-verified paid deals', async () => {
    const now = new Date().toISOString();
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO deals (id,business_id,status,value_minor,currency,customer_acceptance_ref,payment_evidence_ref,verification_status,verified_by_member_id,verified_at,created_at) VALUES ('verified-pkr-http','business-http','won',1250000,'PKR','signed-acceptance-pkr-reference','bank-transfer-pkr-evidence','verified','owner-http',?,?)",
      ).bind(now, now),
      testDatabase.prepare(
        "INSERT INTO deals (id,business_id,status,value_minor,currency,customer_acceptance_ref,payment_evidence_ref,verification_status,verified_by_member_id,verified_at,created_at) VALUES ('verified-usd-http','business-http','won',9900,'USD','signed-acceptance-usd-reference','bank-transfer-usd-evidence','verified','owner-http',?,?)",
      ).bind(now, now),
      testDatabase.prepare(
        "INSERT INTO deals (id,business_id,status,value_minor,currency,verification_status,created_at) VALUES ('unverified-won-http','business-http','won',990000,'PKR','unverified',?)",
      ).bind(now),
      testDatabase.prepare(
        "INSERT INTO deals (id,business_id,status,value_minor,currency,customer_acceptance_ref,verification_status,created_at) VALUES ('pending-payment-http','business-http','pending_payment',300000,'PKR','signed-acceptance-pending-reference','unverified',?)",
      ).bind(now),
    ]);

    const before = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM agent_runs) AS runs,(SELECT COUNT(*) FROM audit_log) AS audits,(SELECT COUNT(*) FROM lead_events) AS events',
    ).first<{tasks:number;runs:number;audits:number;events:number}>();

    for (const role of ['operator', 'viewer']) {
      const analyticsDenied = await apiRequest('/analytics/overview', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(analyticsDenied.status, role + ' analytics').toBe(403);
      expect(await analyticsDenied.json()).toMatchObject({ error: 'FORBIDDEN' });

      const beaconDenied = await apiRequest('/agents/beacon/report', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(beaconDenied.status, role + ' BEACON').toBe(403);
      expect(await beaconDenied.json()).toMatchObject({ error: 'FORBIDDEN' });
    }

    for (const role of ['owner', 'admin']) {
      const analyticsResponse = await apiRequest('/analytics/overview', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(analyticsResponse.status, role + ' analytics').toBe(200);
      expect(analyticsResponse.headers.get('cache-control')).toBe('no-store');
      const analytics = await analyticsResponse.json() as {
        total_businesses:number;
        qualified_businesses:number;
        open_opportunities:number;
        verified_revenue:{PKR_minor:number;PKR_deals:number;USD_minor:number;USD_deals:number};
        pending_payment_deals:number;
        active_services:number;
      };
      expect(analytics).toEqual({
        total_businesses:1,
        qualified_businesses:0,
        open_opportunities:1,
        verified_revenue:{PKR_minor:1250000,PKR_deals:1,USD_minor:9900,USD_deals:1},
        pending_payment_deals:1,
        active_services:1,
      });

      const beaconResponse = await apiRequest('/agents/beacon/report', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(beaconResponse.status, role + ' BEACON').toBe(200);
      expect(beaconResponse.headers.get('cache-control')).toBe('no-store');
      const beacon = await beaconResponse.json() as {
        agent:string;
        mode:string;
        businesses:{total:number};
        discovery_records:{total:number};
        deals:{verified_revenue:Array<{currency:string;total_minor:number;deals:number}>};
        first_sale:{
          setup:{legal_identity_verified:boolean;active_services:number;active_packages:number};
          milestones:{confirmed_discoveries:number;proposals_created:number;accepted_projects:number;verified_paid_deals:number};
        };
        notes:string[];
      };
      expect(beacon).toMatchObject({
        agent:'BEACON',
        mode:'read_only',
        businesses:{total:1},
        discovery_records:{total:1},
        deals:{verified_revenue:[
          {currency:'PKR',total_minor:1250000,deals:1},
          {currency:'USD',total_minor:9900,deals:1},
        ]},
        first_sale:{
          setup:{legal_identity_verified:true,active_services:1,active_packages:1},
          milestones:{confirmed_discoveries:1,proposals_created:1,accepted_projects:3,verified_paid_deals:2},
        },
      });
      expect(beacon.notes.join(' ')).toContain('database reads only');
      expect(beacon.notes.join(' ')).toContain('does not enqueue tasks');
    }

    const after = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM agent_runs) AS runs,(SELECT COUNT(*) FROM audit_log) AS audits,(SELECT COUNT(*) FROM lead_events) AS events',
    ).first<{tasks:number;runs:number;audits:number;events:number}>();
    expect(after).toEqual(before);
  });

  it('serves the task monitor only to Owner/Admin and never exposes raw task payloads or lease secrets', async () => {
    const now = new Date().toISOString();
    const leaseUntil = new Date(Date.now() + 60_000).toISOString();
    const privateCustomerBody = 'PRIVATE_CUSTOMER_BODY_TASK_MONITOR_9f3a';
    const privateInputValue = 'PRIVATE_INPUT_VALUE_TASK_MONITOR_2b7c';
    const privateLeaseToken = 'PRIVATE_CLAIM_TOKEN_TASK_MONITOR_4d8e';
    await testDatabase.batch([
      testDatabase.prepare(
        'INSERT INTO tasks (id,agent_id,task_type,status,priority,input_json,output_json,idempotency_key,run_after,lease_until,attempts,last_error_code,claim_token,max_attempts) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      ).bind(
        'task-running-http','agent-orbit','orbit_queue_audit','running',1,
        JSON.stringify({internal_input:privateInputValue}),
        JSON.stringify({needs_owner_review:3,expired_leases:1,role_task_mismatches:0,internal_note:privateCustomerBody}),
        'private-idempotency-running-http',now,leaseUntil,1,'PRIVATE_LAST_ERROR_TASK_MONITOR',privateLeaseToken,3,
      ),
      testDatabase.prepare(
        'INSERT INTO tasks (id,agent_id,task_type,status,priority,input_json,output_json,idempotency_key,run_after,attempts,max_attempts) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      ).bind(
        'task-queued-http','agent-pulse','pulse_digest','queued',2,
        JSON.stringify({internal_input:privateInputValue}),null,
        'private-idempotency-queued-http',now,0,3,
      ),
      testDatabase.prepare(
        'INSERT INTO tasks (id,agent_id,task_type,status,priority,input_json,output_json,idempotency_key,run_after,attempts,max_attempts,last_error_code,completed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      ).bind(
        'task-complete-http','agent-relay','relay_handover_digest','succeeded',3,
        JSON.stringify({internal_input:privateInputValue}),
        JSON.stringify({total:2,handovers:[{body:privateCustomerBody,email:'private-customer@example.test'}]}),
        'private-idempotency-complete-http',now,1,3,'PRIVATE_COMPLETION_ERROR_CODE',now,
      ),
    ]);

    const before = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM audit_log) AS audits,(SELECT COUNT(*) FROM lead_events) AS events',
    ).first<{tasks:number;audits:number;events:number}>();

    for (const role of ['operator', 'viewer']) {
      const denied = await apiRequest('/tasks?limit=3', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(denied.status, role).toBe(403);
      expect(await denied.json()).toMatchObject({ error: 'FORBIDDEN' });
    }

    for (const role of ['owner', 'admin']) {
      const response = await apiRequest('/tasks?limit=3', {
        token: await accessToken(role + '-http@test.invalid'),
      });
      expect(response.status, role).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      const body = await response.json() as {
        tasks:Array<{
          id:string;agent_id:string;agent_name:string;task_type:string;status:string;
          priority:number;result_summary:string;run_after:string;attempts:number;
          max_attempts:number;completed_at:string|null;
        }>;
      };
      expect(body.tasks.map(task=>task.id)).toEqual([
        'task-running-http','task-queued-http','task-complete-http',
      ]);
      expect(body.tasks[0]).toMatchObject({
        agent_id:'agent-orbit',agent_name:'ORBIT',status:'running',
        result_summary:'Executing internal task…',
      });
      expect(body.tasks[1]).toMatchObject({
        agent_id:'agent-pulse',agent_name:'PULSE',status:'queued',
        result_summary:'Waiting in the scheduler queue',
      });
      expect(body.tasks[2]).toMatchObject({
        agent_id:'agent-relay',agent_name:'RELAY',status:'succeeded',
        result_summary:'2 open inbound handovers · human review required',
      });
      const serialized = JSON.stringify(body);
      for (const secret of [
        privateCustomerBody,privateInputValue,privateLeaseToken,
        'private-customer@example.test','PRIVATE_LAST_ERROR_TASK_MONITOR',
        'PRIVATE_COMPLETION_ERROR_CODE','private-idempotency-',
      ]) expect(serialized).not.toContain(secret);
      for (const task of body.tasks as Array<Record<string,unknown>>) {
        for (const key of [
          'output_json','input_json','claim_token','lease_until',
          'idempotency_key','last_error_code','error_code',
        ]) expect(task).not.toHaveProperty(key);
      }
    }

    const after = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM audit_log) AS audits,(SELECT COUNT(*) FROM lead_events) AS events',
    ).first<{tasks:number;audits:number;events:number}>();
    expect(after).toEqual(before);
  });

  it('keeps scheduler controls Owner-only and redacts agent schedule/quota details from Admin', async () => {
    await testDatabase.prepare(
      "UPDATE agents SET enabled=1,status='dry_run',timezone='UTC',schedule_json=?,quota_json=? WHERE id='agent-beacon'",
    ).bind(
      JSON.stringify({wake_time:'08:15',mode:'dry_run',private_calendar_ref:'owner-only-calendar'}),
      JSON.stringify({daily_limit:7,private_budget_minor:250000}),
    ).run();

    const before = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM audit_log) AS audits,(SELECT COUNT(*) FROM lead_events) AS events,(SELECT value_json FROM workspace_settings WHERE setting_key=?) AS paused',
    ).bind('agents_globally_paused').first<{tasks:number;audits:number;events:number;paused:string}>();

    for (const role of ['operator','viewer']) {
      const agentResponse=await apiRequest('/agents',{token:await accessToken(role+'-http@test.invalid')});
      expect(agentResponse.status,role+' agents').toBe(403);
      expect(await agentResponse.json()).toMatchObject({error:'FORBIDDEN'});

      const statusResponse=await apiRequest('/scheduler/status',{token:await accessToken(role+'-http@test.invalid')});
      expect(statusResponse.status,role+' scheduler status').toBe(403);
      expect(await statusResponse.json()).toMatchObject({error:'FORBIDDEN'});
    }

    const ownerAgentsResponse=await apiRequest('/agents',{token:await accessToken('owner-http@test.invalid')});
    expect(ownerAgentsResponse.status).toBe(200);
    const ownerAgents=await ownerAgentsResponse.json() as {agents:Array<{
      id:string;name:string;enabled:number;status:string;timezone:string;schedule_json:string;quota_json:string;
    }>};
    const ownerBeacon=ownerAgents.agents.find(agent=>agent.id==='agent-beacon');
    expect(ownerBeacon).toMatchObject({
      name:'BEACON',enabled:1,status:'dry_run',timezone:'UTC',
      schedule_json:JSON.stringify({wake_time:'08:15',mode:'dry_run',private_calendar_ref:'owner-only-calendar'}),
      quota_json:JSON.stringify({daily_limit:7,private_budget_minor:250000}),
    });

    const adminAgentsResponse=await apiRequest('/agents',{token:await accessToken('admin-http@test.invalid')});
    expect(adminAgentsResponse.status).toBe(200);
    const adminAgents=await adminAgentsResponse.json() as {agents:Array<{
      id:string;name:string;enabled:number;status:string;timezone:string;schedule_json:string;quota_json:string;
    }>};
    const adminBeacon=adminAgents.agents.find(agent=>agent.id==='agent-beacon');
    expect(adminBeacon).toMatchObject({
      name:'BEACON',enabled:1,status:'dry_run',timezone:'Asia/Karachi',
      schedule_json:'{}',quota_json:'{}',
    });
    const adminPayload=JSON.stringify(adminAgents);
    expect(adminPayload).not.toContain('private_calendar_ref');
    expect(adminPayload).not.toContain('private_budget_minor');

    for (const role of ['owner','admin']) {
      const statusResponse=await apiRequest('/scheduler/status',{
        token:await accessToken(role+'-http@test.invalid'),
      });
      expect(statusResponse.status,role).toBe(200);
      const status=await statusResponse.json() as {
        globally_paused:boolean;enabled_agents:number;queued:number;running:number;
        succeeded:number;failed:number;mode:string;cron_interval_minutes:number;
      };
      expect(status).toMatchObject({
        globally_paused:true,enabled_agents:1,queued:0,running:0,
        succeeded:0,failed:0,mode:'internal_only',cron_interval_minutes:15,
      });
    }

    const after = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM audit_log) AS audits,(SELECT COUNT(*) FROM lead_events) AS events,(SELECT value_json FROM workspace_settings WHERE setting_key=?) AS paused',
    ).bind('agents_globally_paused').first<{tasks:number;audits:number;events:number;paused:string}>();
    expect(after).toEqual(before);
  });

  it('serves proposal readiness only to Owner/Admin using explicit discovery evidence and active packages without creating proposals', async () => {
    const before = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM proposals) AS proposals,(SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM audit_log) AS audits,(SELECT COUNT(*) FROM lead_events) AS events,(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{proposals:number;tasks:number;audits:number;events:number;messages:number}>();

    for (const role of ['operator','viewer']) {
      const denied=await apiRequest('/proposals/readiness',{
        token:await accessToken(role+'-http@test.invalid'),
      });
      expect(denied.status,role).toBe(403);
      expect(await denied.json()).toMatchObject({error:'FORBIDDEN'});
    }

    for (const role of ['owner','admin']) {
      const response=await apiRequest('/proposals/readiness',{
        token:await accessToken(role+'-http@test.invalid'),
      });
      expect(response.status,role).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      const body=await response.json() as {
        proposal_requests:Array<{
          discovery_record_id:string;business_id:string;business_name:string;
          confirmed_need:string;requested_scope:string;proposal_request_evidence:string;
        }>;
        active_packages:Array<{
          service_package_id:string;service_id:string;name:string;scope_json:string;
          price_minor:number;currency:string;delivery_days_min:number;delivery_days_max:number;
          service_name:string;
        }>;
      };
      expect(body.proposal_requests).toHaveLength(1);
      expect(body.proposal_requests[0]).toMatchObject({
        discovery_record_id:'discovery-http',
        business_id:'business-http',
        business_name:'HTTP Test Business',
        confirmed_need:'Customer wants a responsive website and mobile menu.',
        requested_scope:'Responsive website with digital menu',
        proposal_request_evidence:'Customer explicitly requested written proposal during owner meeting.',
      });
      expect(body.active_packages).toHaveLength(1);
      expect(body.active_packages[0]).toMatchObject({
        service_package_id:'package-http',
        service_id:'service-http',
        name:'Starter Website',
        price_minor:4500000,
        currency:'PKR',
        delivery_days_min:10,
        delivery_days_max:14,
        service_name:'Restaurant Website',
      });
      expect(body.active_packages[0].scope_json).toBe('["Responsive website","Digital menu"]');
    }

    const after = await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM proposals) AS proposals,(SELECT COUNT(*) FROM tasks) AS tasks,(SELECT COUNT(*) FROM audit_log) AS audits,(SELECT COUNT(*) FROM lead_events) AS events,(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{proposals:number;tasks:number;audits:number;events:number;messages:number}>();
    expect(after).toEqual(before);
  });


  it('reserves one SCOUT minute quota atomically under concurrent D1 writes', async () => {
    const sourceId='source-concurrent-quota';
    await testDatabase.prepare(
      "INSERT INTO source_registry(id,name,base_url,source_type,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES(?,?,?,'open_dataset','documented_api','under_review',0,1,10)",
    ).bind(
      sourceId,'Concurrent quota D1 fixture','https://overpass.private.coffee/api/interpreter',
    ).run();

    const usageDate=karachiDateOnly(new Date('2026-12-24T07:00:00.000Z'));
    const requestedAt='2026-12-24T07:00:00.000Z';
    const minuteAgo='2026-12-24T06:59:00.000Z';
    const reserve=()=>testDatabase.prepare(SCOUT_QUOTA_RESERVATION_SQL)
      .bind(sourceId,usageDate,requestedAt,sourceId,minuteAgo).run();
    const results=await Promise.all([reserve(),reserve()]);
    const changes=results.map(result=>Number(result.meta.changes||0)).sort((a,b)=>a-b);

    expect(changes).toEqual([0,1]);
    expect(await testDatabase.prepare(
      'SELECT request_count,last_requested_at FROM scout_source_daily_usage WHERE source_id=? AND usage_date=?',
    ).bind(sourceId,usageDate).first()).toEqual({
      request_count:1,last_requested_at:requestedAt,
    });
  });

  it('enforces the exact rolling 60-second SCOUT quota boundary without exceeding the daily cap', async () => {
    const sourceId='source-minute-boundary';
    const usageDate=karachiDateOnly(new Date('2026-12-24T07:00:00.000Z'));
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,source_type,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES(?,?,?,'open_dataset','documented_api','under_review',0,1,2)",
      ).bind(sourceId,'Minute boundary quota fixture','https://overpass.private.coffee/api/interpreter'),
      testDatabase.prepare(
        'INSERT INTO scout_source_daily_usage(source_id,usage_date,request_count,last_requested_at) VALUES(?,?,1,?)',
      ).bind(sourceId,usageDate,'2026-12-24T06:59:00.001Z'),
    ]);

    const reserve=(requestedAt:string,minuteAgo:string)=>testDatabase
      .prepare(SCOUT_QUOTA_RESERVATION_SQL)
      .bind(sourceId,usageDate,requestedAt,sourceId,minuteAgo)
      .run();

    const tooEarly=await reserve('2026-12-24T07:00:00.000Z','2026-12-24T06:59:00.000Z');
    expect(Number(tooEarly.meta.changes||0)).toBe(0);
    expect(await testDatabase.prepare(
      'SELECT request_count,last_requested_at FROM scout_source_daily_usage WHERE source_id=? AND usage_date=?',
    ).bind(sourceId,usageDate).first()).toEqual({
      request_count:1,last_requested_at:'2026-12-24T06:59:00.001Z',
    });

    await testDatabase.prepare(
      'UPDATE scout_source_daily_usage SET last_requested_at=? WHERE source_id=? AND usage_date=?',
    ).bind('2026-12-24T06:59:00.000Z',sourceId,usageDate).run();
    const exactBoundary=await reserve('2026-12-24T07:00:00.000Z','2026-12-24T06:59:00.000Z');
    expect(Number(exactBoundary.meta.changes||0)).toBe(1);

    const dailyCap=await reserve('2026-12-24T07:01:00.000Z','2026-12-24T07:00:00.000Z');
    expect(Number(dailyCap.meta.changes||0)).toBe(0);
    expect(await testDatabase.prepare(
      'SELECT request_count,last_requested_at FROM scout_source_daily_usage WHERE source_id=? AND usage_date=?',
    ).bind(sourceId,usageDate).first()).toEqual({
      request_count:2,last_requested_at:'2026-12-24T07:00:00.000Z',
    });
  });

  it('uses the current source daily quota instead of a stale request snapshot', async () => {
    const sourceId='source-stale-daily-quota';
    const usageDate=karachiDateOnly(new Date('2026-12-24T07:00:00.000Z'));
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,source_type,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES(?,?,?,'open_dataset','documented_api','under_review',0,1,10)",
      ).bind(sourceId,'Stale daily quota fixture',SCOUT_OVERPASS_ENDPOINT),
      testDatabase.prepare(
        'INSERT INTO scout_source_daily_usage(source_id,usage_date,request_count,last_requested_at) VALUES(?,?,2,?)',
      ).bind(sourceId,usageDate,'2026-12-24T06:58:00.000Z'),
      // The request's earlier source read saw 10; the current Owner setting is 2.
      testDatabase.prepare('UPDATE source_registry SET daily_limit=2 WHERE id=?').bind(sourceId),
    ]);

    const staleRequest=await testDatabase.prepare(SCOUT_QUOTA_RESERVATION_SQL)
      .bind(sourceId,usageDate,'2026-12-24T07:00:00.000Z',sourceId,'2026-12-24T06:59:00.000Z')
      .run();
    expect(Number(staleRequest.meta.changes||0)).toBe(0);
    expect(await testDatabase.prepare(
      'SELECT request_count,last_requested_at FROM scout_source_daily_usage WHERE source_id=? AND usage_date=?',
    ).bind(sourceId,usageDate).first()).toEqual({
      request_count:2,last_requested_at:'2026-12-24T06:58:00.000Z',
    });

    await testDatabase.prepare('UPDATE source_registry SET daily_limit=0 WHERE id=?').bind(sourceId).run();
    const emptyDayReservation=await testDatabase.prepare(SCOUT_QUOTA_RESERVATION_SQL)
      .bind(sourceId,'2026-12-25','2026-12-25T07:00:00.000Z',sourceId,'2026-12-25T06:59:00.000Z')
      .run();
    expect(Number(emptyDayReservation.meta.changes||0)).toBe(0);
    expect(await testDatabase.prepare(
      'SELECT COUNT(*) AS count FROM scout_source_daily_usage WHERE source_id=? AND usage_date=?',
    ).bind(sourceId,'2026-12-25').first()).toEqual({count:0});
  });

  it('blocks an SCOUT request when the Karachi-local daily quota is already exhausted', async () => {
    await testDatabase.batch([
      testDatabase.prepare("UPDATE workspace_settings SET value_json='false' WHERE setting_key='agents_globally_paused'"),
      testDatabase.prepare("UPDATE agents SET enabled=1,status='dry_run' WHERE role='lead_discovery'"),
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,terms_url,source_type,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes) VALUES(?,?,?,?,? ,?,'approved',1,?,1,1,10,?,?,?)",
      ).bind(
        'source-daily-exhausted','Daily quota SCOUT fixture',
        'https://overpass.private.coffee/api/interpreter','https://overpass.private.coffee/',
        'open_dataset','documented_api','osm_overpass_private_coffee_v1','owner-http',
        '2026-12-24T06:00:00.000Z','Owner reviewed the provider terms, privacy and attribution.',
      ),
      testDatabase.prepare(
        'INSERT INTO scout_source_daily_usage(source_id,usage_date,request_count,last_requested_at) VALUES(?,?,10,?)',
      ).bind(
        'source-daily-exhausted',karachiDateOnly(new Date()),
        new Date(Date.now()-120_000).toISOString(),
      ),
    ]);

    let providerRequests=0;
    network.use(http.all('https://overpass.private.coffee/api/interpreter',()=>{
      providerRequests++;
      return HttpResponse.json({elements:[]});
    }));

    const before=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      "(SELECT COUNT(*) FROM audit_log WHERE action LIKE 'scout_adapter_%') AS audits",
    ).first<{runs:number;candidates:number;audits:number}>();
    const response=await apiRequest('/agents/scout/sources/source-daily-exhausted/run',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    });
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({error:'SCOUT_DAILY_QUOTA_EXHAUSTED'});
    expect(providerRequests).toBe(0);
    const after=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      "(SELECT COUNT(*) FROM audit_log WHERE action LIKE 'scout_adapter_%') AS audits",
    ).first<{runs:number;candidates:number;audits:number}>();
    expect(after).toEqual(before);
    expect(await testDatabase.prepare(
      'SELECT request_count FROM scout_source_daily_usage WHERE source_id=?',
    ).bind('source-daily-exhausted').first()).toEqual({request_count:10});
  });

  it('runs the approved SCOUT route through a mocked provider and persists only unverified research candidates', async () => {
    await testDatabase.batch([
      testDatabase.prepare("UPDATE workspace_settings SET value_json='false' WHERE setting_key='agents_globally_paused'"),
      testDatabase.prepare("UPDATE agents SET enabled=1,status='dry_run' WHERE role='lead_discovery'"),
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,terms_url,source_type,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes) VALUES(?,?,?,?,? ,?,'approved',1,?,1,1,10,?,?,?)",
      ).bind(
        'source-success-route','SCOUT successful route fixture',
        SCOUT_OVERPASS_ENDPOINT,'https://overpass.private.coffee/',
        'open_dataset','documented_api','osm_overpass_private_coffee_v1','owner-http',
        '2026-12-24T06:00:00.000Z','Owner reviewed provider terms, privacy and OSM attribution.',
      ),
    ]);

    const providerFixture={
      elements:[{
        type:'scout_candidate',id:9501,tags:{
          osm_type:'node',latitude:'24.86',longitude:'67.01',
          name:'Integration Cafe',amenity:'cafe',cuisine:'coffee_shop',
          suburb:'Clifton',website:'https://integration-cafe.example.com/',
        },
      }],
    };
    let providerRequests=0;
    let providerQuery='';
    network.use(http.post(SCOUT_OVERPASS_ENDPOINT,async ({request})=>{
      providerRequests++;
      const body=await request.text();
      providerQuery=new URLSearchParams(body).get('data')||'';
      return HttpResponse.json(providerFixture);
    }));

    const before=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM scout_source_daily_usage) AS usage,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{
      runs:number;candidates:number;usage:number;businesses:number;contacts:number;
      permissions:number;tasks:number;messages:number;
    }>();

    const response=await directApiRequest('/agents/scout/sources/source-success-route/run',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    });
    expect(response.status).toBe(201);
    const result=await response.json() as {
      run_id:string;status:string;candidate_count:number;rejected_count:number;
      candidates:Array<{provider_id:string;name:string;review_status?:string;source_url:string}>;
    };
    expect(result).toMatchObject({
      status:'succeeded',candidate_count:1,rejected_count:0,
      candidates:[{provider_id:'node/9501',name:'Integration Cafe',source_url:'https://www.openstreetmap.org/node/9501'}],
    });
    expect(providerRequests).toBe(1);
    expect(providerQuery).toContain('convert scout_candidate');
    expect(providerQuery).not.toMatch(/phone|email|contact:|opening_hours|operator/i);

    const run=await testDatabase.prepare(
      'SELECT status,http_status,response_bytes,candidate_count,rejected_count,error_code FROM scout_adapter_runs WHERE id=?',
    ).bind(result.run_id).first();
    expect(run).toMatchObject({
      status:'succeeded',http_status:200,response_bytes:expect.any(Number),
      candidate_count:1,rejected_count:0,error_code:null,
    });

    const candidate=await testDatabase.prepare(
      'SELECT provider_id,name,review_status,source_url,website_url FROM scout_candidates WHERE source_id=?',
    ).bind('source-success-route').first();
    expect(candidate).toEqual({
      provider_id:'node/9501',name:'Integration Cafe',review_status:'unverified',
      source_url:'https://www.openstreetmap.org/node/9501',
      website_url:'https://integration-cafe.example.com/',
    });

    const usage=await testDatabase.prepare(
      'SELECT request_count FROM scout_source_daily_usage WHERE source_id=? AND usage_date=?',
    ).bind('source-success-route',karachiDateOnly(new Date())).first();
    expect(usage).toEqual({request_count:1});

    const successAudit=await testDatabase.prepare(
      "SELECT metadata_json FROM audit_log WHERE action='scout_adapter_run_succeeded' AND entity_id=?",
    ).bind(result.run_id).first<{metadata_json:string}>();
    expect(JSON.parse(successAudit!.metadata_json)).toMatchObject({
      request_count:1,crm_businesses_created:0,contacts_created:0,
      contact_permissions_created:0,outbound_messages:0,candidate_count:1,
    });

    const after=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM scout_source_daily_usage) AS usage,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first();
    expect(after).toEqual({
      runs:before!.runs+1,candidates:before!.candidates+1,usage:before!.usage+1,
      businesses:before!.businesses,contacts:before!.contacts,permissions:before!.permissions,
      tasks:before!.tasks,messages:before!.messages,
    });
  });

  it('cancels an SCOUT run when source approval is withdrawn after quota reservation but before provider fetch', async () => {
    await testDatabase.batch([
      testDatabase.prepare("UPDATE workspace_settings SET value_json='false' WHERE setting_key='agents_globally_paused'"),
      testDatabase.prepare("UPDATE agents SET enabled=1,status='dry_run' WHERE role='lead_discovery'"),
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,terms_url,source_type,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes) VALUES(?,?,?,?,? ,?,'approved',1,?,1,1,10,?,?,?)",
      ).bind(
        'source-revocation-race','SCOUT source-revocation race fixture',
        SCOUT_OVERPASS_ENDPOINT,'https://overpass.private.coffee/',
        'open_dataset','documented_api','osm_overpass_private_coffee_v1','owner-http',
        '2026-12-24T06:00:00.000Z','Owner reviewed provider terms, privacy and OSM attribution.',
      ),
    ]);

    let providerRequests=0;
    network.use(http.post(SCOUT_OVERPASS_ENDPOINT,()=>{
      providerRequests++;
      return HttpResponse.json({elements:[]});
    }));

    const before=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM scout_source_daily_usage) AS usage,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{
      runs:number;candidates:number;usage:number;businesses:number;contacts:number;
      permissions:number;tasks:number;messages:number;
    }>();

    const response=await directApiRequest('/agents/scout/sources/source-revocation-race/run',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    },db=>instrumentD1Batch(db,{
      // The first batch reserves quota and records the run. Revoke source
      // approval before the route performs its second, pre-fetch gate check.
      afterBatch:async batchNumber=>{
        if(batchNumber===1) {
          await db.prepare(
            "UPDATE source_registry SET status='blocked',automation_allowed=0,adapter_enabled=0 WHERE id='source-revocation-race'",
          ).run();
        }
      },
    }));

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({error:'SOURCE_DISABLED'});
    expect(providerRequests).toBe(0);

    const cancelled=await testDatabase.prepare(
      'SELECT status,error_code FROM scout_adapter_runs WHERE source_id=?',
    ).bind('source-revocation-race').first();
    expect(cancelled).toEqual({status:'cancelled',error_code:'SOURCE_DISABLED'});

    const audit=await testDatabase.prepare(
      "SELECT metadata_json FROM audit_log WHERE action='scout_adapter_run_cancelled' AND entity_id=(SELECT id FROM scout_adapter_runs WHERE source_id=?)",
    ).bind('source-revocation-race').first<{metadata_json:string}>();
    expect(JSON.parse(audit!.metadata_json)).toMatchObject({
      source_id:'source-revocation-race',error_code:'SOURCE_DISABLED',request_count:0,
    });

    const after=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM scout_source_daily_usage) AS usage,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first();
    expect(after).toEqual({
      runs:before!.runs+1,candidates:before!.candidates,usage:before!.usage+1,
      businesses:before!.businesses,contacts:before!.contacts,permissions:before!.permissions,
      tasks:before!.tasks,messages:before!.messages,
    });
  });

  it('cancels an SCOUT run when the global pause is raised after quota reservation but before provider fetch', async () => {
    await testDatabase.batch([
      testDatabase.prepare("UPDATE workspace_settings SET value_json='false' WHERE setting_key='agents_globally_paused'"),
      testDatabase.prepare("UPDATE agents SET enabled=1,status='dry_run' WHERE role='lead_discovery'"),
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,terms_url,source_type,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes) VALUES(?,?,?,?,? ,?,'approved',1,?,1,1,10,?,?,?)",
      ).bind(
        'source-pause-race','SCOUT pause-race fixture',
        SCOUT_OVERPASS_ENDPOINT,'https://overpass.private.coffee/',
        'open_dataset','documented_api','osm_overpass_private_coffee_v1','owner-http',
        '2026-12-24T06:00:00.000Z','Owner reviewed provider terms, privacy and OSM attribution.',
      ),
    ]);

    let providerRequests=0;
    network.use(http.post(SCOUT_OVERPASS_ENDPOINT,()=>{
      providerRequests++;
      return HttpResponse.json({elements:[]});
    }));

    const before=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM scout_source_daily_usage) AS usage,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{
      runs:number;candidates:number;usage:number;businesses:number;contacts:number;
      permissions:number;tasks:number;messages:number;
    }>();

    const response=await directApiRequest('/agents/scout/sources/source-pause-race/run',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    },db=>instrumentD1Batch(db,{
      // The first batch reserves quota and records the run. Raise the pause
      // before the route performs its second, pre-fetch gate check.
      afterBatch:async batchNumber=>{
        if(batchNumber===1) {
          await db.prepare(
            "UPDATE workspace_settings SET value_json='true' WHERE setting_key='agents_globally_paused'",
          ).run();
        }
      },
    }));

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({error:'GLOBAL_PAUSE'});
    expect(providerRequests).toBe(0);

    const cancelled=await testDatabase.prepare(
      'SELECT status,error_code FROM scout_adapter_runs WHERE source_id=?',
    ).bind('source-pause-race').first();
    expect(cancelled).toEqual({status:'cancelled',error_code:'GLOBAL_PAUSE'});

    const audit=await testDatabase.prepare(
      "SELECT metadata_json FROM audit_log WHERE action='scout_adapter_run_cancelled' AND entity_id=(SELECT id FROM scout_adapter_runs WHERE source_id=?)",
    ).bind('source-pause-race').first<{metadata_json:string}>();
    expect(JSON.parse(audit!.metadata_json)).toMatchObject({
      source_id:'source-pause-race',error_code:'GLOBAL_PAUSE',request_count:0,
    });

    const after=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM scout_source_daily_usage) AS usage,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first();
    expect(after).toEqual({
      runs:before!.runs+1,candidates:before!.candidates,usage:before!.usage+1,
      businesses:before!.businesses,contacts:before!.contacts,permissions:before!.permissions,
      tasks:before!.tasks,messages:before!.messages,
    });
  });

  it('records atomic SCOUT result-commit failures and leaves no candidate or CRM records', async () => {
    await testDatabase.batch([
      testDatabase.prepare("UPDATE workspace_settings SET value_json='false' WHERE setting_key='agents_globally_paused'"),
      testDatabase.prepare("UPDATE agents SET enabled=1,status='dry_run' WHERE role='lead_discovery'"),
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,terms_url,source_type,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes) VALUES(?,?,?,?,? ,?,'approved',1,?,1,1,10,?,?,?)",
      ).bind(
        'source-persist-failure','SCOUT D1 failure fixture',
        SCOUT_OVERPASS_ENDPOINT,'https://overpass.private.coffee/',
        'open_dataset','documented_api','osm_overpass_private_coffee_v1','owner-http',
        '2026-12-24T06:00:00.000Z','Owner reviewed provider terms, privacy and OSM attribution.',
      ),
    ]);

    const providerFixture={elements:[{
      type:'scout_candidate',id:9601,tags:{
        osm_type:'node',latitude:'24.86',longitude:'67.01',
        name:'Persistence Failure Cafe',amenity:'cafe',
      },
    }]};
    let providerRequests=0;
    network.use(http.post(SCOUT_OVERPASS_ENDPOINT,()=>{
      providerRequests++;
      return HttpResponse.json(providerFixture);
    }));

    const before=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{
      runs:number;candidates:number;businesses:number;contacts:number;
      permissions:number;tasks:number;messages:number;
    }>();

    const response=await directApiRequest('/agents/scout/sources/source-persist-failure/run',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    },db=>instrumentD1Batch(db,{failOnBatch:2}));

    expect(response.status).toBe(502);
    const failure=await response.json() as {error:string;run_id:string;failure_stage:string};
    expect(failure).toMatchObject({
      error:'SCOUT_RESULT_COMMIT_FAILED',failure_stage:'result_commit',
    });
    expect(providerRequests).toBe(1);

    const run=await testDatabase.prepare(
      'SELECT status,error_code,candidate_count,response_bytes FROM scout_adapter_runs WHERE id=?',
    ).bind(failure.run_id).first();
    expect(run).toEqual({
      status:'failed',error_code:'SCOUT_RESULT_COMMIT_FAILED',
      candidate_count:0,response_bytes:0,
    });

    const audit=await testDatabase.prepare(
      "SELECT metadata_json FROM audit_log WHERE action='scout_adapter_run_failed' AND entity_id=?",
    ).bind(failure.run_id).first<{metadata_json:string}>();
    expect(JSON.parse(audit!.metadata_json)).toMatchObject({
      source_id:'source-persist-failure',error_code:'SCOUT_RESULT_COMMIT_FAILED',
      request_count:1,failure_stage:'result_commit',
    });

    const after=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first();
    expect(after).toEqual({
      runs:before!.runs+1,candidates:before!.candidates,businesses:before!.businesses,
      contacts:before!.contacts,permissions:before!.permissions,tasks:before!.tasks,messages:before!.messages,
    });
  });

  it('records a provider 429 as a failed SCOUT run without importing or creating CRM records', async () => {
    await testDatabase.batch([
      testDatabase.prepare("UPDATE workspace_settings SET value_json='false' WHERE setting_key='agents_globally_paused'"),
      testDatabase.prepare("UPDATE agents SET enabled=1,status='dry_run' WHERE role='lead_discovery'"),
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,terms_url,source_type,access_method,status,automation_allowed,adapter_id,adapter_enabled,rate_limit_per_minute,daily_limit,approved_by_member_id,reviewed_at,review_notes) VALUES(?,?,?,?,? ,?,'approved',1,?,1,1,10,?,?,?)",
      ).bind(
        'source-rate-limited-route','SCOUT rate-limit failure fixture',
        SCOUT_OVERPASS_ENDPOINT,'https://overpass.private.coffee/',
        'open_dataset','documented_api','osm_overpass_private_coffee_v1','owner-http',
        '2026-12-24T06:00:00.000Z','Owner reviewed provider terms, privacy and OSM attribution.',
      ),
    ]);

    let providerRequests=0;
    network.use(http.post(SCOUT_OVERPASS_ENDPOINT,()=>{
      providerRequests++;
      return new HttpResponse('Provider rate limit reached',{status:429});
    }));

    const before=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{
      runs:number;candidates:number;businesses:number;contacts:number;
      permissions:number;tasks:number;messages:number;
    }>();

    const response=await directApiRequest('/agents/scout/sources/source-rate-limited-route/run',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    });
    expect(response.status).toBe(502);
    const failure=await response.json() as {error:string;run_id:string;failure_stage:string};
    expect(failure).toMatchObject({
      error:'SCOUT_PROVIDER_RATE_LIMITED',failure_stage:'provider_fetch',
    });
    expect(providerRequests).toBe(1);

    const run=await testDatabase.prepare(
      'SELECT status,response_bytes,candidate_count,rejected_count,error_code FROM scout_adapter_runs WHERE id=?',
    ).bind(failure.run_id).first();
    expect(run).toEqual({
      status:'failed',response_bytes:0,candidate_count:0,rejected_count:0,
      error_code:'SCOUT_PROVIDER_RATE_LIMITED',
    });

    const audit=await testDatabase.prepare(
      "SELECT metadata_json FROM audit_log WHERE action='scout_adapter_run_failed' AND entity_id=?",
    ).bind(failure.run_id).first<{metadata_json:string}>();
    expect(JSON.parse(audit!.metadata_json)).toMatchObject({
      source_id:'source-rate-limited-route',error_code:'SCOUT_PROVIDER_RATE_LIMITED',
      request_count:1,failure_stage:'provider_fetch',
    });
    expect(await testDatabase.prepare(
      'SELECT request_count FROM scout_source_daily_usage WHERE source_id=? AND usage_date=?',
    ).bind('source-rate-limited-route',karachiDateOnly(new Date())).first()).toEqual({request_count:1});

    const after=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first();
    expect(after).toEqual({
      runs:before!.runs+1,candidates:before!.candidates,businesses:before!.businesses,
      contacts:before!.contacts,permissions:before!.permissions,tasks:before!.tasks,messages:before!.messages,
    });
  });

  it('keeps the SCOUT provider offline while global agent pause is active and writes no run or candidate records', async () => {
    const before=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM scout_source_daily_usage) AS usage,'+
      "(SELECT COUNT(*) FROM audit_log WHERE action LIKE 'scout_adapter_%') AS audits",
    ).first<{runs:number;candidates:number;usage:number;audits:number}>();

    const viewerAttempt=await apiRequest('/agents/scout/sources/no-source/run',{
      method:'POST',
      token:await accessToken('viewer-http@test.invalid'),
      body:{},
    });
    expect(viewerAttempt.status).toBe(403);
    expect(await viewerAttempt.json()).toMatchObject({error:'OWNER_REQUIRED'});

    const ownerAttempt=await apiRequest('/agents/scout/sources/no-source/run',{
      method:'POST',
      token:await accessToken('owner-http@test.invalid'),
      body:{},
    });
    expect(ownerAttempt.status).toBe(409);
    expect(await ownerAttempt.json()).toMatchObject({error:'SCHEDULER_GLOBALLY_PAUSED'});

    const candidates=await apiRequest('/agents/scout/candidates',{
      token:await accessToken('owner-http@test.invalid'),
    });
    expect(candidates.status).toBe(200);
    expect(await candidates.json()).toMatchObject({candidates:[]});

    const after=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM scout_adapter_runs) AS runs,'+
      '(SELECT COUNT(*) FROM scout_candidates) AS candidates,'+
      '(SELECT COUNT(*) FROM scout_source_daily_usage) AS usage,'+
      "(SELECT COUNT(*) FROM audit_log WHERE action LIKE 'scout_adapter_%') AS audits",
    ).first<{runs:number;candidates:number;usage:number;audits:number}>();
    expect(after).toEqual(before);
    expect(await testDatabase.prepare(
      "SELECT value_json FROM workspace_settings WHERE setting_key='agents_globally_paused'",
    ).first()).toEqual({value_json:'true'});
  });


  it('serves SCOUT run history read-only to Owner/Admin and denies other workspace roles', async () => {
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,source_type,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES('source-run-history','SCOUT history fixture','https://overpass.private.coffee/api/interpreter','open_dataset','documented_api','approved',0,1,10)",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_adapter_runs(id,source_id,adapter_id,started_by_member_id,requested_at,finished_at,status,http_status,response_bytes,candidate_count,rejected_count,error_code) VALUES('run-history-old','source-run-history','osm_overpass_private_coffee_v1','owner-http','2026-12-22T08:00:00.000Z','2026-12-22T08:00:02.000Z','succeeded',200,1200,3,1,NULL)",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_adapter_runs(id,source_id,adapter_id,started_by_member_id,requested_at,finished_at,status,http_status,response_bytes,candidate_count,rejected_count,error_code) VALUES('run-history-new','source-run-history','osm_overpass_private_coffee_v1','owner-http','2026-12-22T09:00:00.000Z','2026-12-22T09:00:01.000Z','failed',503,0,0,0,'SCOUT_PROVIDER_HTTP_ERROR')",
      ),
    ]);

    const before=await testDatabase.prepare(
      'SELECT COUNT(*) AS runs FROM scout_adapter_runs',
    ).first<{runs:number}>();
    expect(before).toEqual({runs:2});

    for(const role of ['operator','viewer']) {
      const denied=await apiRequest('/agents/scout/runs',{
        token:await accessToken(role+'-http@test.invalid'),
      });
      expect(denied.status,role).toBe(403);
      expect(await denied.json()).toMatchObject({error:'FORBIDDEN'});
    }

    for(const role of ['owner','admin']) {
      const response=await apiRequest('/agents/scout/runs',{
        token:await accessToken(role+'-http@test.invalid'),
      });
      expect(response.status,role).toBe(200);
      const body=await response.json() as {runs:Array<{
        id:string;source_id:string;adapter_id:string;requested_at:string;finished_at:string|null;
        status:string;http_status:number|null;response_bytes:number;candidate_count:number;
        rejected_count:number;error_code:string|null;
      }>};
      expect(body.runs).toHaveLength(2);
      expect(body.runs[0]).toMatchObject({
        id:'run-history-new',status:'failed',http_status:503,
        response_bytes:0,candidate_count:0,rejected_count:0,
        error_code:'SCOUT_PROVIDER_HTTP_ERROR',
      });
      expect(body.runs[1]).toMatchObject({
        id:'run-history-old',status:'succeeded',http_status:200,
        response_bytes:1200,candidate_count:3,rejected_count:1,error_code:null,
      });
    }

    const after=await testDatabase.prepare(
      'SELECT COUNT(*) AS runs FROM scout_adapter_runs',
    ).first<{runs:number}>();
    expect(after).toEqual(before);
  });

  it('requires independent Owner evidence to review SCOUT candidates and imports only a business record', async () => {
    await testDatabase.batch([
      testDatabase.prepare(
        "INSERT INTO businesses(id,name,normalized_name,domain,website_url,industry,city,country_code,pipeline_stage,priority) VALUES('business-existing-domain','Existing Domain Cafe','existing domain cafe','existing-domain-block.example.test','https://existing-domain-block.example.test','Cafe','Karachi','PK','new','low')",
      ),
      testDatabase.prepare(
        "INSERT INTO businesses(id,name,normalized_name,domain,website_url,industry,city,country_code,pipeline_stage,priority) VALUES('business-existing-name','Matching Name Cafe','matching name cafe','existing-name-block.example.test','https://existing-name-block.example.test','Cafe','Karachi','PK','new','low')",
      ),
      testDatabase.prepare(
        "INSERT INTO source_registry(id,name,base_url,source_type,access_method,status,automation_allowed,rate_limit_per_minute,daily_limit) VALUES('source-osm-review','OSM review fixture','https://overpass.private.coffee/api/interpreter','open_dataset','documented_api','approved',1,1,10)",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-review','source-osm-review','osm_overpass_private_coffee_v1','node/991','node','Harbour Cafe','cafe','Clifton','https://harbour-cafe.example.test',24.86,67.01,'https://www.openstreetmap.org/node/991','https://www.openstreetmap.org/copyright','2026-12-22T10:00:00.000Z','2026-12-22T10:00:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-rejected','source-osm-review','osm_overpass_private_coffee_v1','node/992','node','Rejected Cafe','cafe','Clifton','https://rejected-cafe.example.test',24.86,67.02,'https://www.openstreetmap.org/node/992','https://www.openstreetmap.org/copyright','2026-12-22T10:01:00.000Z','2026-12-22T10:01:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-no-website','source-osm-review','osm_overpass_private_coffee_v1','node/1001','node','Website Unknown Cafe','cafe','Clifton',NULL,24.86,67.11,'https://www.openstreetmap.org/node/1001','https://www.openstreetmap.org/copyright','2026-12-22T10:10:00.000Z','2026-12-22T10:10:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-review-race','source-osm-review','osm_overpass_private_coffee_v1','node/993','node','Review Race Cafe','cafe','Clifton','https://review-race-cafe.example.test',24.86,67.03,'https://www.openstreetmap.org/node/993','https://www.openstreetmap.org/copyright','2026-12-22T10:02:00.000Z','2026-12-22T10:02:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-review-write-failure','source-osm-review','osm_overpass_private_coffee_v1','node/994','node','Review Failure Cafe','cafe','Clifton','https://review-failure-cafe.example.test',24.86,67.04,'https://www.openstreetmap.org/node/994','https://www.openstreetmap.org/copyright','2026-12-22T10:03:00.000Z','2026-12-22T10:03:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-domain-race-one','source-osm-review','osm_overpass_private_coffee_v1','node/995','node','Shared Domain Cafe One','cafe','Clifton','https://shared-domain-race.example.test',24.86,67.05,'https://www.openstreetmap.org/node/995','https://www.openstreetmap.org/copyright','2026-12-22T10:04:00.000Z','2026-12-22T10:04:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-domain-race-two','source-osm-review','osm_overpass_private_coffee_v1','node/996','node','Shared Domain Cafe Two','cafe','Clifton','https://shared-domain-race.example.test',24.86,67.06,'https://www.openstreetmap.org/node/996','https://www.openstreetmap.org/copyright','2026-12-22T10:05:00.000Z','2026-12-22T10:05:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-name-race-one','source-osm-review','osm_overpass_private_coffee_v1','node/997','node','Shared Name Cafe','cafe','Clifton','https://shared-name-one.example.test',24.86,67.07,'https://www.openstreetmap.org/node/997','https://www.openstreetmap.org/copyright','2026-12-22T10:06:00.000Z','2026-12-22T10:06:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-name-race-two','source-osm-review','osm_overpass_private_coffee_v1','node/998','node',' shared name cafe ','cafe','Clifton','https://shared-name-two.example.test',24.86,67.08,'https://www.openstreetmap.org/node/998','https://www.openstreetmap.org/copyright','2026-12-22T10:07:00.000Z','2026-12-22T10:07:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-existing-domain','source-osm-review','osm_overpass_private_coffee_v1','node/999','node','New Domain Candidate Cafe','cafe','Clifton','https://existing-domain-block.example.test',24.86,67.09,'https://www.openstreetmap.org/node/999','https://www.openstreetmap.org/copyright','2026-12-22T10:08:00.000Z','2026-12-22T10:08:00.000Z','unverified')",
      ),
      testDatabase.prepare(
        "INSERT INTO scout_candidates(id,source_id,adapter_id,provider_id,provider_type,name,amenity,suburb,website_url,latitude,longitude,source_url,attribution_url,first_seen_at,last_seen_at,review_status) VALUES('candidate-existing-name','source-osm-review','osm_overpass_private_coffee_v1','node/1000','node',' MATCHING NAME CAFE ','cafe','Clifton','https://new-name-block-candidate.example.test',24.86,67.10,'https://www.openstreetmap.org/node/1000','https://www.openstreetmap.org/copyright','2026-12-22T10:09:00.000Z','2026-12-22T10:09:00.000Z','unverified')",
      ),
    ]);

    const before=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{businesses:number;contacts:number;permissions:number;tasks:number;messages:number}>();

    for (const [candidateId,evidenceUrl,note] of [
      ['candidate-existing-domain','https://evidence-existing-domain.example.com/business','Independently checked the business against a separate source before import.'],
      ['candidate-existing-name','https://evidence-existing-name.example.com/business','Independently checked the business identity against a separate source.'],
    ] as const) {
      const reviewed=await apiRequest(`/agents/scout/candidates/${candidateId}/review`,{
        method:'POST',token:await accessToken('owner-http@test.invalid'),
        body:{review_status:'verified',review_note:note,verification_url:evidenceUrl},
      });
      expect(reviewed.status).toBe(200);
    }

    const existingDuplicateBefore=await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM businesses) AS businesses,"+
      "(SELECT COUNT(*) FROM sources) AS sources,"+
      "(SELECT COUNT(*) FROM lead_events) AS lead_events,"+
      "(SELECT COUNT(*) FROM audit_log WHERE action='scout_candidate_imported') AS import_audits",
    ).first();
    for (const [candidateId,existingBusinessId] of [
      ['candidate-existing-domain','business-existing-domain'],
      ['candidate-existing-name','business-existing-name'],
    ] as const) {
      const duplicateImport=await apiRequest(`/agents/scout/candidates/${candidateId}/import`,{
        method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
      });
      expect(duplicateImport.status).toBe(409);
      expect(await duplicateImport.json()).toMatchObject({
        error:'SCOUT_IMPORT_DUPLICATE_REVIEW_REQUIRED',
        existing_business_id:existingBusinessId,
      });
      expect(await testDatabase.prepare(
        'SELECT review_status,imported_business_id FROM scout_candidates WHERE id=?',
      ).bind(candidateId).first()).toEqual({review_status:'verified',imported_business_id:null});
    }
    const existingDuplicateAfter=await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM businesses) AS businesses,"+
      "(SELECT COUNT(*) FROM sources) AS sources,"+
      "(SELECT COUNT(*) FROM lead_events) AS lead_events,"+
      "(SELECT COUNT(*) FROM audit_log WHERE action='scout_candidate_imported') AS import_audits",
    ).first();
    expect(existingDuplicateAfter).toEqual(existingDuplicateBefore);

    const operatorReview=await apiRequest('/agents/scout/candidates/candidate-review/review',{
      method:'POST',token:await accessToken('operator-http@test.invalid'),
      body:{review_status:'verified',review_note:'Checked independently',verification_url:'https://harbour-cafe.example.com/about'},
    });
    expect(operatorReview.status).toBe(403);
    expect(await operatorReview.json()).toMatchObject({error:'OWNER_REQUIRED'});

    await testDatabase.prepare(
      "CREATE TRIGGER fail_scout_candidate_review_audit BEFORE INSERT ON audit_log WHEN NEW.action='scout_candidate_reviewed' AND NEW.entity_id='candidate-review-write-failure' BEGIN SELECT RAISE(ABORT,'injected SCOUT review audit failure'); END",
    ).run();
    const reviewWriteFailure=await apiRequest('/agents/scout/candidates/candidate-review-write-failure/review',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),
      body:{
        review_status:'verified',
        review_note:'Independently confirmed this candidate using a separate business source.',
        verification_url:'https://review-failure-cafe.example.com/about',
      },
    });
    expect(reviewWriteFailure.status).toBe(500);
    expect(await reviewWriteFailure.json()).toMatchObject({error:'SCOUT_CANDIDATE_REVIEW_WRITE_FAILED'});
    await testDatabase.prepare('DROP TRIGGER fail_scout_candidate_review_audit').run();
    expect(await testDatabase.prepare(
      'SELECT review_status,reviewed_by_member_id,reviewed_at FROM scout_candidates WHERE id=?',
    ).bind('candidate-review-write-failure').first()).toEqual({
      review_status:'unverified',reviewed_by_member_id:null,reviewed_at:null,
    });
    expect(await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='scout_candidate_reviewed' AND entity_id=?",
    ).bind('candidate-review-write-failure').first()).toEqual({count:0});

    const [verifiedRaceAttempt,rejectedRaceAttempt]=await Promise.all([
      apiRequest('/agents/scout/candidates/candidate-review-race/review',{
        method:'POST',token:await accessToken('owner-http@test.invalid'),
        body:{
          review_status:'verified',
          review_note:'Independently confirmed this candidate using a separate business source.',
          verification_url:'https://review-race-cafe.example.com/about',
        },
      }),
      apiRequest('/agents/scout/candidates/candidate-review-race/review',{
        method:'POST',token:await accessToken('owner-http@test.invalid'),
        body:{
          review_status:'rejected',
          review_note:'The parallel review found insufficient evidence to accept this listing.',
        },
      }),
    ]);
    expect([verifiedRaceAttempt.status,rejectedRaceAttempt.status].sort()).toEqual([200,409]);
    const reviewRaceConflict=verifiedRaceAttempt.status===409?verifiedRaceAttempt:rejectedRaceAttempt;
    expect(await reviewRaceConflict.json()).toMatchObject({
      error:expect.stringMatching(/^SCOUT_CANDIDATE_ALREADY_REVIEWED$|^SCOUT_CANDIDATE_REVIEW_CONFLICT$/),
    });
    const racedCandidate=await testDatabase.prepare(
      'SELECT review_status,reviewed_by_member_id,reviewed_at,imported_business_id FROM scout_candidates WHERE id=?',
    ).bind('candidate-review-race').first<{
      review_status:string;reviewed_by_member_id:string|null;reviewed_at:string|null;imported_business_id:string|null;
    }>();
    expect(racedCandidate).toMatchObject({
      reviewed_by_member_id:'owner-http',reviewed_at:expect.any(String),imported_business_id:null,
    });
    expect(['verified','rejected']).toContain(racedCandidate!.review_status);
    const raceAudit=await testDatabase.prepare(
      "SELECT metadata_json FROM audit_log WHERE action='scout_candidate_reviewed' AND entity_id=?",
    ).bind('candidate-review-race').all<{metadata_json:string}>();
    expect(raceAudit.results).toHaveLength(1);
    expect(JSON.parse(raceAudit.results![0].metadata_json).review_status).toBe(racedCandidate!.review_status);

    const missingEvidence=await apiRequest('/agents/scout/candidates/candidate-review/review',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),
      body:{review_status:'verified',review_note:'Checked independently'},
    });
    expect(missingEvidence.status).toBe(400);
    expect(await missingEvidence.json()).toMatchObject({error:'SCOUT_INDEPENDENT_EVIDENCE_REQUIRED'});

    const providerOnlyEvidence=await apiRequest('/agents/scout/candidates/candidate-review/review',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),
      body:{review_status:'verified',review_note:'Checked provider record only',verification_url:'https://www.openstreetmap.org/node/991'},
    });
    expect(providerOnlyEvidence.status).toBe(400);
    expect(await providerOnlyEvidence.json()).toMatchObject({error:'SCOUT_EVIDENCE_MUST_BE_INDEPENDENT'});

    for (const providerUrl of [
      'https://docs.overpass.private.coffee/terms',
      'https://docs.openstreetmap.org./about',
    ]) {
      const providerSubdomainEvidence=await apiRequest('/agents/scout/candidates/candidate-review/review',{
        method:'POST',token:await accessToken('owner-http@test.invalid'),
        body:{
          review_status:'verified',
          review_note:'This must not satisfy independent verification from a separate source.',
          verification_url:providerUrl,
        },
      });
      expect(providerSubdomainEvidence.status).toBe(400);
      expect(await providerSubdomainEvidence.json()).toMatchObject({error:'SCOUT_EVIDENCE_MUST_BE_INDEPENDENT'});
    }

    const verified=await apiRequest('/agents/scout/candidates/candidate-review/review',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),
      body:{
        review_status:'verified',
        review_note:'Independently confirmed the cafe name and Clifton location on its official business page.',
        verification_url:'https://harbour-cafe.example.com/about',
      },
    });
    expect(verified.status).toBe(200);
    expect(await verified.json()).toMatchObject({success:true,review_status:'verified'});

    const repeatedReview=await apiRequest('/agents/scout/candidates/candidate-review/review',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),
      body:{
        review_status:'verified',
        review_note:'Independently confirmed the cafe name and Clifton location on its official business page.',
        verification_url:'https://harbour-cafe.example.com/about',
      },
    });
    expect(repeatedReview.status).toBe(409);
    expect(await repeatedReview.json()).toMatchObject({error:'SCOUT_CANDIDATE_ALREADY_REVIEWED'});

    const operatorImport=await apiRequest('/agents/scout/candidates/candidate-review/import',{
      method:'POST',token:await accessToken('operator-http@test.invalid'),body:{},
    });
    expect(operatorImport.status).toBe(403);

    const importFailureBefore=await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM businesses) AS businesses,"+
      "(SELECT COUNT(*) FROM sources) AS sources,"+
      "(SELECT COUNT(*) FROM lead_events) AS lead_events,"+
      "(SELECT COUNT(*) FROM audit_log WHERE action='scout_candidate_imported') AS import_audits",
    ).first<{
      businesses:number;sources:number;lead_events:number;import_audits:number;
    }>();
    // Abort the third statement in the real D1 batch (after the business
    // insert and candidate link). D1 must roll the entire batch back.
    await testDatabase.prepare(
      "CREATE TRIGGER fail_scout_candidate_import_source BEFORE INSERT ON sources WHEN NEW.source_name='Owner-reviewed independent business source' BEGIN SELECT RAISE(ABORT,'injected SCOUT source write failure'); END",
    ).run();
    const failedImport=await apiRequest('/agents/scout/candidates/candidate-review/import',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    });
    expect(failedImport.status).toBe(500);
    expect(await failedImport.json()).toMatchObject({error:'SCOUT_CANDIDATE_IMPORT_WRITE_FAILED'});
    await testDatabase.prepare('DROP TRIGGER fail_scout_candidate_import_source').run();
    const afterFailedImport=await testDatabase.prepare(
      "SELECT (SELECT COUNT(*) FROM businesses) AS businesses,"+
      "(SELECT COUNT(*) FROM sources) AS sources,"+
      "(SELECT COUNT(*) FROM lead_events) AS lead_events,"+
      "(SELECT COUNT(*) FROM audit_log WHERE action='scout_candidate_imported') AS import_audits",
    ).first();
    expect(afterFailedImport).toEqual(importFailureBefore);
    expect(await testDatabase.prepare(
      'SELECT review_status,imported_business_id FROM scout_candidates WHERE id=?',
    ).bind('candidate-review').first()).toEqual({review_status:'verified',imported_business_id:null});

    const [firstImportAttempt,secondImportAttempt]=await Promise.all([
      apiRequest('/agents/scout/candidates/candidate-review/import',{
        method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
      }),
      apiRequest('/agents/scout/candidates/candidate-review/import',{
        method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
      }),
    ]);
    expect([firstImportAttempt.status,secondImportAttempt.status].sort()).toEqual([201,409]);
    const imported=firstImportAttempt.status===201?firstImportAttempt:secondImportAttempt;
    const competingImport=firstImportAttempt.status===409?firstImportAttempt:secondImportAttempt;
    expect(await competingImport.json()).toMatchObject({
      error:expect.stringMatching(/^SCOUT_CANDIDATE_ALREADY_IMPORTED$|^SCOUT_CANDIDATE_IMPORT_CONFLICT$/),
    });
    const importedBody=await imported.json() as {business_id:string;business:{name:string;industry:string;city:string;website_url:string|null}};
    expect(importedBody.business).toEqual({
      name:'Harbour Cafe',industry:'Cafe',city:'Karachi',website_url:'https://harbour-cafe.example.test',
    });
    const candidate=await testDatabase.prepare(
      'SELECT review_status,reviewed_by_member_id,imported_business_id FROM scout_candidates WHERE id=?',
    ).bind('candidate-review').first();
    expect(candidate).toMatchObject({
      review_status:'verified',reviewed_by_member_id:'owner-http',imported_business_id:importedBody.business_id,
    });

    const crmBusiness=await testDatabase.prepare(
      'SELECT name,industry,city,country_code,pipeline_stage,priority FROM businesses WHERE id=?',
    ).bind(importedBody.business_id).first();
    expect(crmBusiness).toEqual({
      name:'Harbour Cafe',industry:'Cafe',city:'Karachi',country_code:'PK',pipeline_stage:'new',priority:'low',
    });
    expect(await testDatabase.prepare(
      'SELECT source_url,status FROM sources WHERE business_id=?',
    ).bind(importedBody.business_id).first()).toEqual({
      source_url:'https://harbour-cafe.example.com/about',status:'verified',
    });

    const websiteLessReview=await apiRequest('/agents/scout/candidates/candidate-no-website/review',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),
      body:{
        review_status:'verified',
        review_note:'Independently verified this cafe identity and location; no public website was found.',
        verification_url:'https://independent-directory.example.com/website-unknown-cafe',
      },
    });
    expect(websiteLessReview.status).toBe(200);
    const websiteLessImport=await apiRequest('/agents/scout/candidates/candidate-no-website/import',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    });
    expect(websiteLessImport.status).toBe(201);
    const websiteLessBody=await websiteLessImport.json() as {
      business_id:string;
      business:{name:string;industry:string;city:string;website_url:string|null};
    };
    expect(websiteLessBody.business).toEqual({
      name:'Website Unknown Cafe',industry:'Cafe',city:'Karachi',website_url:null,
    });
    expect(await testDatabase.prepare(
      'SELECT domain,website_url,city,country_code FROM businesses WHERE id=?',
    ).bind(websiteLessBody.business_id).first()).toEqual({
      domain:null,website_url:null,city:'Karachi',country_code:'PK',
    });
    expect(await testDatabase.prepare(
      'SELECT source_url,status FROM sources WHERE business_id=?',
    ).bind(websiteLessBody.business_id).first()).toEqual({
      source_url:'https://independent-directory.example.com/website-unknown-cafe',status:'verified',
    });
    expect(await testDatabase.prepare(
      'SELECT review_status,imported_business_id FROM scout_candidates WHERE id=?',
    ).bind('candidate-no-website').first()).toMatchObject({
      review_status:'verified',imported_business_id:websiteLessBody.business_id,
    });

    for (const [candidateId,evidencePath,note] of [
      ['candidate-domain-race-one','/about','Independently verified the first listing against its separate business source.'],
      ['candidate-domain-race-two','/contact','Independently verified the second listing against its separate business source.'],
    ] as const) {
      const reviewed=await apiRequest(`/agents/scout/candidates/${candidateId}/review`,{
        method:'POST',token:await accessToken('owner-http@test.invalid'),
        body:{
          review_status:'verified',
          review_note:note,
          verification_url:`https://shared-domain-race.example.com${evidencePath}`,
        },
      });
      expect(reviewed.status).toBe(200);
    }

    const [domainImportOne,domainImportTwo]=await Promise.all([
      apiRequest('/agents/scout/candidates/candidate-domain-race-one/import',{
        method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
      }),
      apiRequest('/agents/scout/candidates/candidate-domain-race-two/import',{
        method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
      }),
    ]);
    expect([domainImportOne.status,domainImportTwo.status].sort()).toEqual([201,409]);
    const domainImportConflict=domainImportOne.status===409?domainImportOne:domainImportTwo;
    expect(await domainImportConflict.json()).toMatchObject({
      error:expect.stringMatching(/^SCOUT_IMPORT_DUPLICATE_REVIEW_REQUIRED$|^SCOUT_CANDIDATE_IMPORT_CONFLICT$/),
    });
    const sharedDomainBusinesses=await testDatabase.prepare(
      'SELECT id,name FROM businesses WHERE domain=?',
    ).bind('shared-domain-race.example.test').all<{id:string;name:string}>();
    expect(sharedDomainBusinesses.results).toHaveLength(1);
    const domainRaceCandidates=await testDatabase.prepare(
      'SELECT id,imported_business_id FROM scout_candidates WHERE id IN (?,?) ORDER BY id',
    ).bind('candidate-domain-race-one','candidate-domain-race-two').all<{
      id:string;imported_business_id:string|null;
    }>();
    expect(domainRaceCandidates.results?.filter(candidate=>candidate.imported_business_id)).toHaveLength(1);
    expect(domainRaceCandidates.results?.filter(candidate=>!candidate.imported_business_id)).toHaveLength(1);
    const domainRaceAudit=await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='scout_candidate_imported' AND metadata_json LIKE '%candidate-domain-race-%'",
    ).first<{count:number}>();
    expect(domainRaceAudit?.count).toBe(1);

    for (const [candidateId,evidencePath,note] of [
      ['candidate-name-race-one','/about','Independently verified the first same-name listing from its own business source.'],
      ['candidate-name-race-two','/contact','Independently verified the second same-name listing from its own business source.'],
    ] as const) {
      const reviewed=await apiRequest(`/agents/scout/candidates/${candidateId}/review`,{
        method:'POST',token:await accessToken('owner-http@test.invalid'),
        body:{
          review_status:'verified',
          review_note:note,
          verification_url:`https://shared-name-${candidateId.endsWith('one')?'one':'two'}.example.com${evidencePath}`,
        },
      });
      expect(reviewed.status).toBe(200);
    }
    const [nameImportOne,nameImportTwo]=await Promise.all([
      apiRequest('/agents/scout/candidates/candidate-name-race-one/import',{
        method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
      }),
      apiRequest('/agents/scout/candidates/candidate-name-race-two/import',{
        method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
      }),
    ]);
    expect([nameImportOne.status,nameImportTwo.status].sort()).toEqual([201,409]);
    const nameImportConflict=nameImportOne.status===409?nameImportOne:nameImportTwo;
    expect(await nameImportConflict.json()).toMatchObject({
      error:expect.stringMatching(/^SCOUT_IMPORT_DUPLICATE_REVIEW_REQUIRED$|^SCOUT_CANDIDATE_IMPORT_CONFLICT$/),
    });
    const normalizedNameBusinesses=await testDatabase.prepare(
      "SELECT id,name FROM businesses WHERE normalized_name='shared name cafe' AND city='Karachi' AND country_code='PK'",
    ).all<{id:string;name:string}>();
    expect(normalizedNameBusinesses.results).toHaveLength(1);
    const nameRaceCandidates=await testDatabase.prepare(
      'SELECT id,imported_business_id FROM scout_candidates WHERE id IN (?,?) ORDER BY id',
    ).bind('candidate-name-race-one','candidate-name-race-two').all<{
      id:string;imported_business_id:string|null;
    }>();
    expect(nameRaceCandidates.results?.filter(candidate=>candidate.imported_business_id)).toHaveLength(1);
    expect(nameRaceCandidates.results?.filter(candidate=>!candidate.imported_business_id)).toHaveLength(1);
    const nameRaceAudit=await testDatabase.prepare(
      "SELECT COUNT(*) AS count FROM audit_log WHERE action='scout_candidate_imported' AND (metadata_json LIKE '%candidate-name-race-one%' OR metadata_json LIKE '%candidate-name-race-two%')",
    ).first<{count:number}>();
    expect(nameRaceAudit?.count).toBe(1);

    const repeatedImport=await apiRequest('/agents/scout/candidates/candidate-review/import',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    });
    expect(repeatedImport.status).toBe(409);
    expect(await repeatedImport.json()).toMatchObject({error:'SCOUT_CANDIDATE_ALREADY_IMPORTED'});

    const rejected=await apiRequest('/agents/scout/candidates/candidate-rejected/review',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),
      body:{review_status:'rejected',review_note:'Independent review found this listing did not match the business.'},
    });
    expect(rejected.status).toBe(200);
    expect(await rejected.json()).toMatchObject({success:true,review_status:'rejected'});

    const rejectedImport=await apiRequest('/agents/scout/candidates/candidate-rejected/import',{
      method:'POST',token:await accessToken('owner-http@test.invalid'),body:{},
    });
    expect(rejectedImport.status).toBe(409);
    expect(await rejectedImport.json()).toMatchObject({error:'SCOUT_CANDIDATE_OWNER_REVIEW_REQUIRED'});
    expect(await testDatabase.prepare(
      'SELECT review_status,imported_business_id FROM scout_candidates WHERE id=?',
    ).bind('candidate-rejected').first()).toEqual({review_status:'rejected',imported_business_id:null});

    const after=await testDatabase.prepare(
      'SELECT (SELECT COUNT(*) FROM businesses) AS businesses,'+
      '(SELECT COUNT(*) FROM contacts) AS contacts,'+
      '(SELECT COUNT(*) FROM contact_permissions) AS permissions,'+
      '(SELECT COUNT(*) FROM tasks) AS tasks,'+
      '(SELECT COUNT(*) FROM messages) AS messages',
    ).first<{businesses:number;contacts:number;permissions:number;tasks:number;messages:number}>();
    expect(after).toEqual({
      // The website-backed import, website-less import and one winner from
      // each duplicate-race pair add four businesses total.
      businesses:before!.businesses+4,contacts:before!.contacts,
      permissions:before!.permissions,tasks:before!.tasks,messages:before!.messages,
    });
  });

});
