import { describe, expect, it } from 'vitest';
import { verifyCloudflareAccessJwt } from '../src/shared/accessJwt';

const encoder = new TextEncoder();
function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('=', '').replaceAll('+', '-').replaceAll('/', '_');
}
function encodeJson(value: unknown): string {
  return base64Url(encoder.encode(JSON.stringify(value)));
}
async function signedToken(
  issuer: string,
  audience: string | string[],
  pair: CryptoKeyPair,
  overrides: Record<string, unknown> = {},
  algorithm = 'RS256',
): Promise<string> {
  const header = encodeJson({ alg: algorithm, kid: 'shared-kid' });
  const payload = encodeJson({
    iss: issuer, aud: audience, exp: Math.floor(Date.now() / 1000) + 300,
    email: 'owner@example.com', ...overrides,
  });
  const data = encoder.encode(header + '.' + payload);
  const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, data));
  return header + '.' + payload + '.' + base64Url(signature);
}
async function keyPair(): Promise<CryptoKeyPair> {
  return crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true, ['sign', 'verify'],
  ) as Promise<CryptoKeyPair>;
}
function jwksFetcher(pair: CryptoKeyPair) {
  return async () => new Response(JSON.stringify({ keys: [{ ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'shared-kid', alg: 'RS256' }] }), {
    status: 200, headers: { 'content-type': 'application/json' },
  });
}
function unsignedMalformedJsonToken(header: unknown, payload: unknown): string {
  return encodeJson(header) + '.' + encodeJson(payload) + '.AA';
}

describe('Cloudflare Access JWT verification', () => {
  it('rejects oversized tokens, invalid issuer URLs and invalid audiences before fetching JWKS', async () => {
    const issuer = 'https://input-bounds.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair);
    let fetchCount = 0;
    const fetcher = async () => {
      fetchCount += 1;
      return jwksFetcher(pair)();
    };

    await expect(verifyCloudflareAccessJwt('x'.repeat(16_385), { issuer, audience: 'app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(token, { issuer: 'http://input-bounds.example.cloudflareaccess.com', audience: 'app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(token, { issuer: issuer + '/unexpected-path', audience: 'app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(token, { issuer: 'https://user:pass@input-bounds.example.cloudflareaccess.com', audience: 'app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: '   ' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'a'.repeat(1025) }, fetcher)).resolves.toBeNull();
    expect(fetchCount).toBe(0);
  });

  it('accepts a valid token with the configured issuer and audience', async () => {
    const issuer = 'https://preview.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, ['other-app', 'preview-app'], pair);
    await expect(verifyCloudflareAccessJwt(token, { issuer: issuer + '/', audience: 'preview-app' }, jwksFetcher(pair)))
      .resolves.toEqual({ email: 'owner@example.com', name: undefined, user_uuid: undefined });
  });

  it('maps the signed Cloudflare Access sub claim to the stable user identifier', async () => {
    const issuer = 'https://subject-check.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair, { sub: 'access-user-subject-123' });
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, jwksFetcher(pair)))
      .resolves.toEqual({ email: 'owner@example.com', name: undefined, user_uuid: 'access-user-subject-123' });
  });

  it('prefers an explicit user_uuid claim over the standard sub claim', async () => {
    const issuer = 'https://user-uuid-precedence.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair, {
      user_uuid: 'custom-access-user-uuid',
      sub: 'standard-access-subject',
    });
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, jwksFetcher(pair)))
      .resolves.toEqual({ email: 'owner@example.com', name: undefined, user_uuid: 'custom-access-user-uuid' });
  });

  it('falls back to the standard sub when a custom user_uuid claim is oversized', async () => {
    const issuer = 'https://oversized-user-uuid.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair, {
      user_uuid: 'x'.repeat(129),
      sub: 'stable-access-subject',
    });
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, jwksFetcher(pair)))
      .resolves.toEqual({ email: 'owner@example.com', name: undefined, user_uuid: 'stable-access-subject' });
  });

  it('rejects malformed token structure, JSON shapes and unsupported signing algorithms', async () => {
    const issuer = 'https://preview.example.cloudflareaccess.com';
    const pair = await keyPair();
    const unsupported = await signedToken(issuer, 'preview-app', pair, {}, 'HS256');
    const config = { issuer, audience: 'preview-app' };
    const fetcher = jwksFetcher(pair);
    await expect(verifyCloudflareAccessJwt('not.a.jwt', config, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt('only.two', config, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(unsupported, config, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(unsignedMalformedJsonToken(null, { iss: issuer }), config, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(unsignedMalformedJsonToken([], { iss: issuer }), config, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(unsignedMalformedJsonToken({ alg: 'RS256', kid: 'x' }, null), config, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(unsignedMalformedJsonToken({ alg: 'RS256', kid: 'x' }, []), config, fetcher)).resolves.toBeNull();
  });

  it('rejects issuer and audience mismatches before fetching signing keys', async () => {
    const issuer = 'https://preview.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'production-app', pair);
    let fetchCount = 0;
    const fetcher = async () => { fetchCount += 1; return new Response(JSON.stringify({ keys: [] })); };
    await expect(verifyCloudflareAccessJwt(token, { issuer: 'https://production.example.cloudflareaccess.com', audience: 'production-app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'preview-app' }, fetcher)).resolves.toBeNull();
    expect(fetchCount).toBe(0);
  });

  it('rejects expired, non-finite and not-yet-valid time claims', async () => {
    const issuer = 'https://time-check.example.cloudflareaccess.com';
    const pair = await keyPair();
    const fetcher = jwksFetcher(pair);
    const expired = await signedToken(issuer, 'app', pair, { exp: Math.floor(Date.now() / 1000) - 1 });
    const future = await signedToken(issuer, 'app', pair, { nbf: Math.floor(Date.now() / 1000) + 60 });
    const malformedNbfString = await signedToken(issuer, 'app', pair, { nbf: 'not-a-number' });
    const malformedNbfNull = await signedToken(issuer, 'app', pair, { nbf: null });
    const malformedExpString = await signedToken(issuer, 'app', pair, { exp: 'not-a-number' });
    await expect(verifyCloudflareAccessJwt(expired, { issuer, audience: 'app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(future, { issuer, audience: 'app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(malformedNbfString, { issuer, audience: 'app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(malformedNbfNull, { issuer, audience: 'app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(malformedExpString, { issuer, audience: 'app' }, fetcher)).resolves.toBeNull();
  });

  it('rejects a token whose signature does not match the issuer signing key', async () => {
    const issuer = 'https://signature-check.example.cloudflareaccess.com';
    const signingPair = await keyPair();
    const unrelatedPair = await keyPair();
    const token = await signedToken(issuer, 'app', signingPair);
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, jwksFetcher(unrelatedPair))).resolves.toBeNull();
  });

  it('rejects a matching RSA JWK that is marked for encryption rather than signatures', async () => {
    const issuer = 'https://key-use-check.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair);
    const exported = await crypto.subtle.exportKey('jwk', pair.publicKey);
    const fetcher = async () => new Response(JSON.stringify({
      keys: [{ ...exported, kid: 'shared-kid', alg: 'RS256', use: 'enc', key_ops: ['verify'] }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, fetcher)).resolves.toBeNull();
  });

  it('returns null for malformed signature encoding instead of throwing', async () => {
    const issuer = 'https://malformed-signature.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair);
    const malformed = token.slice(0, token.lastIndexOf('.') + 1) + '%%%';
    await expect(verifyCloudflareAccessJwt(malformed, { issuer, audience: 'app' }, jwksFetcher(pair))).resolves.toBeNull();
  });

  it('rejects empty or malformed optional JWK metadata and ignores non-object JWKS entries', async () => {
    const issuer = 'https://malformed-jwk-metadata.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair);
    const exported = await crypto.subtle.exportKey('jwk', pair.publicKey);
    const invalidMetadataFetcher = async () => new Response(JSON.stringify({
      keys: [
        null,
        'not-a-key',
        { ...exported, kid: 'shared-kid', alg: '', use: 'sig', key_ops: ['verify'] },
        { ...exported, kid: 'shared-kid', alg: 'RS256', use: '', key_ops: ['verify'] },
        { ...exported, kid: 'shared-kid', alg: 'RS256', use: 'sig', key_ops: 'verify' },
      ],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, invalidMetadataFetcher)).resolves.toBeNull();
  });

  it('does not reuse cached signing keys across Access issuers', async () => {
    const issuerA = 'https://org-a.example.cloudflareaccess.com';
    const issuerB = 'https://org-b.example.cloudflareaccess.com';
    const pairA = await keyPair();
    const pairB = await keyPair();
    const tokenA = await signedToken(issuerA, 'app-a', pairA);
    const tokenB = await signedToken(issuerB, 'app-b', pairB);
    await expect(verifyCloudflareAccessJwt(tokenA, { issuer: issuerA, audience: 'app-a' }, jwksFetcher(pairA))).resolves.not.toBeNull();
    await expect(verifyCloudflareAccessJwt(tokenB, { issuer: issuerB, audience: 'app-b' }, jwksFetcher(pairB))).resolves.not.toBeNull();
  });
  it('refreshes cached JWKS once when Cloudflare Access presents a newly rotated kid', async () => {
    const issuer = 'https://jwks-key-rotation.example.cloudflareaccess.com';
    const oldPair = await keyPair();
    const newPair = await keyPair();
    const makeToken = async (pair: CryptoKeyPair, kid: string): Promise<string> => {
      const header = encodeJson({ alg: 'RS256', kid });
      const payload = encodeJson({
        iss: issuer, aud: 'app', exp: Math.floor(Date.now() / 1000) + 300,
        email: 'owner@example.com',
      });
      const data = encoder.encode(header + '.' + payload);
      const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, data));
      return header + '.' + payload + '.' + base64Url(signature);
    };
    const oldToken = await makeToken(oldPair, 'old-kid');
    const newToken = await makeToken(newPair, 'new-kid');
    let fetchCount = 0;
    const fetcher: typeof fetch = async () => {
      fetchCount += 1;
      const pair = fetchCount === 1 ? oldPair : newPair;
      const kid = fetchCount === 1 ? 'old-kid' : 'new-kid';
      const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
      return new Response(JSON.stringify({ keys: [{ ...jwk, kid, alg: 'RS256', use: 'sig' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    };

    await expect(verifyCloudflareAccessJwt(oldToken, { issuer, audience: 'app' }, fetcher)).resolves.not.toBeNull();
    await expect(verifyCloudflareAccessJwt(newToken, { issuer, audience: 'app' }, fetcher)).resolves.not.toBeNull();
    expect(fetchCount).toBe(2);
  });

  it('shares one in-flight JWKS refresh across concurrent Access verifications', async () => {
    const issuer = 'https://jwks-concurrent.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair);
    let fetchCount = 0;
    const fetcher: typeof fetch = async () => {
      fetchCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return jwksFetcher(pair)();
    };

    const results = await Promise.all(
      Array.from({ length: 8 }, () => verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, fetcher)),
    );
    expect(results.every((result) => result !== null)).toBe(true);
    expect(fetchCount).toBe(1);
  });

  it('bounds JWKS response size and signing-key count', async () => {
    const issuer = 'https://jwks-bounds.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair);
    const oversizedLength = async () => new Response('{}', {
      status: 200,
      headers: { 'content-length': String(64 * 1024 + 1) },
    });
    const oversizedStream = async () => new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(64 * 1024 + 1));
        controller.close();
      },
    }), { status: 200 });
    const tooManyKeys = async () => new Response(JSON.stringify({ keys: Array.from({ length: 33 }, () => ({})) }), {
      status: 200,
    });

    for (const fetcher of [oversizedLength, oversizedStream, tooManyKeys]) {
      await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, fetcher)).resolves.toBeNull();
    }
  });

  it('passes a five-second abort signal to the Access JWKS fetch', async () => {
    const issuer = 'https://jwks-timeout.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair);
    let signal: AbortSignal | null | undefined;
    const fetcher: typeof fetch = async (_input, init) => {
      signal = init?.signal as AbortSignal | null | undefined;
      return jwksFetcher(pair)();
    };

    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, fetcher)).resolves.not.toBeNull();
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);
  });

  it('keeps concurrent JWKS refreshes isolated by issuer', async () => {
    const issuerA = 'https://jwks-parallel-a.example.cloudflareaccess.com';
    const issuerB = 'https://jwks-parallel-b.example.cloudflareaccess.com';
    const pairA = await keyPair();
    const pairB = await keyPair();
    const tokenA = await signedToken(issuerA, 'app-a', pairA);
    const tokenB = await signedToken(issuerB, 'app-b', pairB);
    let fetchCountA = 0;
    let fetchCountB = 0;
    const fetcherA: typeof fetch = async () => {
      fetchCountA += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return jwksFetcher(pairA)();
    };
    const fetcherB: typeof fetch = async () => {
      fetchCountB += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return jwksFetcher(pairB)();
    };

    const [resultA, resultB] = await Promise.all([
      verifyCloudflareAccessJwt(tokenA, { issuer: issuerA, audience: 'app-a' }, fetcherA),
      verifyCloudflareAccessJwt(tokenB, { issuer: issuerB, audience: 'app-b' }, fetcherB),
    ]);
    expect(resultA).not.toBeNull();
    expect(resultB).not.toBeNull();
    expect(fetchCountA).toBe(1);
    expect(fetchCountB).toBe(1);
  });

  it('retries after a transient JWKS failure instead of retaining a rejected in-flight request', async () => {
    const issuer = 'https://jwks-retry.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair);
    let fetchCount = 0;
    const fetcher: typeof fetch = async () => {
      fetchCount += 1;
      if (fetchCount === 1) return new Response('temporarily unavailable', { status: 503 });
      return jwksFetcher(pair)();
    };

    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, fetcher)).resolves.toBeNull();
    await expect(verifyCloudflareAccessJwt(token, { issuer, audience: 'app' }, fetcher)).resolves.not.toBeNull();
    expect(fetchCount).toBe(2);
  });

  it('returns null when the issuer JWKS endpoint is unavailable or malformed', async () => {
    const issuer = 'https://jwks-unavailable.example.cloudflareaccess.com';
    const pair = await keyPair();
    const token = await signedToken(issuer, 'app', pair);
    const config = { issuer, audience: 'app' };
    const failingFetchers: Array<typeof fetch> = [
      async () => { throw new Error('simulated network failure'); },
      async () => new Response('unavailable', { status: 503 }),
      async () => new Response('{malformed json', { status: 200 }),
    ];

    for (const fetcher of failingFetchers) {
      await expect(verifyCloudflareAccessJwt(token, config, fetcher)).resolves.toBeNull();
    }
  });

  it('normalizes and bounds optional name and stable-identifier claims', async () => {
    const issuer = 'https://identity-claim-bounds.example.cloudflareaccess.com';
    const pair = await keyPair();
    const config = { issuer, audience: 'app' };

    const normalized = await signedToken(issuer, 'app', pair, {
      name: '  Workspace Owner  ',
      user_uuid: '  owner-uuid  ',
      sub: 'ignored-subject',
    });
    await expect(verifyCloudflareAccessJwt(normalized, config, jwksFetcher(pair)))
      .resolves.toEqual({
        email: 'owner@example.com',
        name: 'Workspace Owner',
        user_uuid: 'owner-uuid',
      });

    const malformed = await signedToken(issuer, 'app', pair, {
      name: { display: 'not a string' },
      user_uuid: { id: 'not a string' },
      sub: '  stable-subject  ',
    });
    await expect(verifyCloudflareAccessJwt(malformed, config, jwksFetcher(pair)))
      .resolves.toEqual({
        email: 'owner@example.com',
        name: undefined,
        user_uuid: 'stable-subject',
      });

    const oversized = await signedToken(issuer, 'app', pair, {
      name: 'n'.repeat(81),
      user_uuid: 42,
      sub: 's'.repeat(129),
    });
    await expect(verifyCloudflareAccessJwt(oversized, config, jwksFetcher(pair)))
      .resolves.toEqual({
        email: 'owner@example.com',
        name: undefined,
        user_uuid: undefined,
      });
  });

});
