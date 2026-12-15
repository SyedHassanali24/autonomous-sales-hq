type AccessJwtHeader = { alg?: string; kid?: string };
type AccessJwtPayload = { iss?: string; aud?: string | string[]; exp?: number; nbf?: number; email?: string; name?: string; user_uuid?: string };
type AccessJwk = JsonWebKey & { kid?: string; alg?: string; use?: string };
type AccessJwtConfig = { issuer: string; audience: string };
let accessJwksCache: { issuer: string; expiresAt: number; keys: AccessJwk[] } | null = null;

function decodeBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(base64);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeJwtPart<T>(value: string): T {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as T;
}

async function getAccessJwks(issuer: string, fetcher: typeof fetch): Promise<AccessJwk[]> {
  if (accessJwksCache && accessJwksCache.issuer === issuer && accessJwksCache.expiresAt > Date.now()) return accessJwksCache.keys;
  const response = await fetcher(issuer + '/cdn-cgi/access/certs', { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error('ACCESS_JWKS_UNAVAILABLE');
  const body = await response.json() as { keys?: AccessJwk[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) throw new Error('ACCESS_JWKS_INVALID');
  accessJwksCache = { issuer, keys: body.keys, expiresAt: Date.now() + 5 * 60 * 1000 };
  return body.keys;
}

export async function verifyCloudflareAccessJwt(
  token: string,
  config: AccessJwtConfig,
  fetcher: typeof fetch = fetch,
): Promise<{ email?: string; name?: string; user_uuid?: string } | null> {
  const issuer = config.issuer.endsWith('/') ? config.issuer.slice(0, -1) : config.issuer;
  const audience = config.audience;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header: AccessJwtHeader;
  let payload: AccessJwtPayload;
  try {
    header = decodeJwtPart<AccessJwtHeader>(parts[0]);
    payload = decodeJwtPart<AccessJwtPayload>(parts[1]);
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || !header.kid) return null;

  const now = Math.floor(Date.now() / 1000);
  const audienceMatches = Array.isArray(payload.aud)
    ? payload.aud.includes(audience)
    : payload.aud === audience;
  if (
    payload.iss !== issuer ||
    !audienceMatches ||
    typeof payload.exp !== 'number' ||
    payload.exp <= now ||
    (payload.nbf !== undefined && (typeof payload.nbf !== 'number' || payload.nbf > now)) ||
    typeof payload.email !== 'string'
  ) return null;

  const jwk = (await getAccessJwks(issuer, fetcher)).find((key) => key.kid === header.kid && (!key.alg || key.alg === 'RS256'));
  if (!jwk) return null;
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
  return { email: payload.email, name: payload.name, user_uuid: payload.user_uuid };
}
