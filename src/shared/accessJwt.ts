type AccessJwtHeader = { alg?: string; kid?: string };
type AccessJwtPayload = { iss?: string; aud?: string | string[]; exp?: number; nbf?: number; email?: string; name?: unknown; user_uuid?: unknown; sub?: unknown };
type AccessJwk = JsonWebKey & { kid?: string; alg?: string; use?: string };
type AccessJwtConfig = { issuer: string; audience: string };
let accessJwksCache: { issuer: string; expiresAt: number; keys: AccessJwk[] } | null = null;
const accessJwksInFlight = new Map<string, Promise<AccessJwk[]>>();

const ACCESS_JWKS_TIMEOUT_MS = 5_000;
const ACCESS_JWKS_MAX_BYTES = 64 * 1024;
const ACCESS_JWKS_MAX_KEYS = 32;

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeJwtPart<T>(value: string): T {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as T;
}

async function fetchAccessJwks(issuer: string, fetcher: typeof fetch): Promise<AccessJwk[]> {
  const response = await fetcher(issuer + '/cdn-cgi/access/certs', {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(ACCESS_JWKS_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error('ACCESS_JWKS_UNAVAILABLE');

  const contentLength = response.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength) || Number(contentLength) > ACCESS_JWKS_MAX_BYTES) {
      throw new Error('ACCESS_JWKS_TOO_LARGE');
    }
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error('ACCESS_JWKS_INVALID');
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > ACCESS_JWKS_MAX_BYTES) {
        await reader.cancel();
        throw new Error('ACCESS_JWKS_TOO_LARGE');
      }
      chunks.push(value);
    }
  } catch (error) {
    try { await reader.cancel(); } catch { /* response stream may already be closed */ }
    throw error;
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const body = JSON.parse(new TextDecoder().decode(bytes)) as { keys?: unknown };
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Array.isArray(body.keys) ||
    body.keys.length === 0 || body.keys.length > ACCESS_JWKS_MAX_KEYS) {
    throw new Error('ACCESS_JWKS_INVALID');
  }

  return body.keys as AccessJwk[];
}

async function getAccessJwks(issuer: string, fetcher: typeof fetch, forceRefresh = false): Promise<AccessJwk[]> {
  if (!forceRefresh && accessJwksCache && accessJwksCache.issuer === issuer && accessJwksCache.expiresAt > Date.now()) {
    return accessJwksCache.keys;
  }

  const currentRequest = accessJwksInFlight.get(issuer);
  if (currentRequest) return currentRequest;

  const pending = fetchAccessJwks(issuer, fetcher);
  accessJwksInFlight.set(issuer, pending);
  try {
    const keys = await pending;
    accessJwksCache = { issuer, keys, expiresAt: Date.now() + 5 * 60 * 1000 };
    return keys;
  } finally {
    if (accessJwksInFlight.get(issuer) === pending) accessJwksInFlight.delete(issuer);
  }
}
function normalizeAccessIssuer(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 512) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      !url.hostname ||
      url.username ||
      url.password ||
      url.port ||
      (url.pathname !== '' && url.pathname !== '/') ||
      url.search ||
      url.hash
    ) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export async function verifyCloudflareAccessJwt(
  token: string,
  config: AccessJwtConfig,
  fetcher: typeof fetch = fetch,
): Promise<{ email?: string; name?: string; user_uuid?: string } | null> {
  if (typeof token !== 'string' || token.length > 16_384) return null;
  const issuer = normalizeAccessIssuer(config.issuer);
  const audience = config.audience;
  if (!issuer || typeof audience !== 'string' || audience.trim().length === 0 || audience.length > 1024) return null;
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) return null;

  let header: AccessJwtHeader;
  let payload: AccessJwtPayload;
  try {
    const decodedHeader: unknown = decodeJwtPart<unknown>(parts[0]);
    const decodedPayload: unknown = decodeJwtPart<unknown>(parts[1]);
    if (
      decodedHeader === null || typeof decodedHeader !== 'object' || Array.isArray(decodedHeader) ||
      decodedPayload === null || typeof decodedPayload !== 'object' || Array.isArray(decodedPayload)
    ) return null;
    header = decodedHeader as AccessJwtHeader;
    payload = decodedPayload as AccessJwtPayload;
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || header.kid.length === 0) return null;

  const now = Math.floor(Date.now() / 1000);
  const audienceMatches = Array.isArray(payload.aud)
    ? payload.aud.includes(audience)
    : payload.aud === audience;
  if (
    payload.iss !== issuer ||
    !audienceMatches ||
    typeof payload.exp !== 'number' ||
    !Number.isFinite(payload.exp) ||
    payload.exp <= now ||
    (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || !Number.isFinite(payload.nbf) || payload.nbf > now)) ||
    typeof payload.email !== 'string'
  ) return null;

  const findVerificationKey = (keys: AccessJwk[]): AccessJwk | undefined => keys.find((candidate) => {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false;
    const key = candidate as AccessJwk;
    return key.kid === header.kid &&
      key.kty === 'RSA' &&
      (key.alg === undefined || key.alg === 'RS256') &&
      (key.use === undefined || key.use === 'sig') &&
      (key.key_ops === undefined || (Array.isArray(key.key_ops) && key.key_ops.includes('verify')));
  });

  let jwk: AccessJwk | undefined;
  try {
    let keys = await getAccessJwks(issuer, fetcher);
    jwk = findVerificationKey(keys);
    // Cloudflare Access may rotate signing keys before the five-minute cache expires.
    // Refresh once on an unknown kid; concurrent refreshes for this issuer share one request.
    if (!jwk) {
      keys = await getAccessJwks(issuer, fetcher, true);
      jwk = findVerificationKey(keys);
    }
  } catch {
    // An unavailable or malformed JWKS response must never escape the verifier.
    return null;
  }
  if (!jwk) return null;

  try {
    const publicKey = await crypto.subtle.importKey(
      'jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'],
    );
    const signatureBytes = decodeBase64Url(parts[2]);
    const signatureBuffer = new ArrayBuffer(signatureBytes.byteLength);
    new Uint8Array(signatureBuffer).set(signatureBytes);
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      publicKey,
      signatureBuffer,
      new TextEncoder().encode(parts[0] + '.' + parts[1]),
    );
    if (!valid) return null;
    const requestedUserUuid = typeof payload.user_uuid === 'string' ? payload.user_uuid.trim() : '';
    const subject = typeof payload.sub === 'string' ? payload.sub.trim() : '';
    const userUuid = requestedUserUuid.length > 0 && requestedUserUuid.length <= 128
      ? requestedUserUuid
      : subject.length > 0 && subject.length <= 128
        ? subject
        : undefined;
    const displayName = typeof payload.name === 'string' ? payload.name.trim() : '';
    const name = displayName.length > 0 && displayName.length <= 80 ? displayName : undefined;
    return { email: payload.email, name, user_uuid: userUuid };
  } catch {
    // Invalid JWK material or malformed signature bytes are an invalid token, not an auth outage.
    return null;
  }
}
