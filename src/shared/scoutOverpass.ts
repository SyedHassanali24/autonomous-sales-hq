import { normalizeCredentialFreeHttpsUrl } from './sources';
import { isPublicHostname } from './publicHostname';

export const SCOUT_OVERPASS_ADAPTER_ID = 'osm_overpass_private_coffee_v1';
export const SCOUT_OVERPASS_ENDPOINT = 'https://overpass.private.coffee/api/interpreter';
export const SCOUT_OVERPASS_TERMS_URL = 'https://overpass.private.coffee/';
export const SCOUT_OSM_ATTRIBUTION_URL = 'https://www.openstreetmap.org/copyright';
export const SCOUT_OVERPASS_MAX_RESULTS = 50;
export const SCOUT_OVERPASS_MAX_RESPONSE_BYTES = 1_000_000;

// A deliberately broad, fixed Karachi metro window. It is a search window,
// not a legal or municipal boundary and every returned record remains unverified.
const KARACHI_BOUNDS = {
  south:24.759555817,
  west:66.652885437,
  north:25.6510581344,
  east:67.5849169905,
} as const;
// Derive the provider query window from the parser's bounds so the two cannot drift.
const KARACHI_BBOX = [
  KARACHI_BOUNDS.south,
  KARACHI_BOUNDS.west,
  KARACHI_BOUNDS.north,
  KARACHI_BOUNDS.east,
].join(',');

export type ScoutOverpassSource = {
  id: string;
  name: string;
  base_url: string;
  terms_url: string | null;
  source_type: string;
  access_method: string;
  status: string;
  automation_allowed: number;
  adapter_id: string | null;
  adapter_enabled: number;
  rate_limit_per_minute: number;
  daily_limit: number;
  approved_by_member_id: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
};

export type ScoutOverpassCandidate = {
  provider_id: string;
  provider_type: 'node' | 'way' | 'relation';
  name: string;
  amenity: 'restaurant' | 'cafe';
  cuisine: string | null;
  street: string | null;
  suburb: string | null;
  postcode: string | null;
  website_url: string | null;
  latitude: number;
  longitude: number;
  source_url: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function boundedTag(tags: Record<string, unknown>, key: string, max = 160): string | null {
  const value = tags[key];
  if (typeof value !== 'string') return null;
  const normalized = value.trim().replace(/\s+/g, ' ');
  return normalized && normalized.length <= max ? normalized : null;
}

function safeWebsite(value: string | null): string | null {
  if (!value) return null;
  return normalizeCredentialFreeHttpsUrl(value);
}

export function buildScoutOverpassQuery(): string {
  return [
    '[out:json][timeout:20];',
    'nwr["amenity"~"^(restaurant|cafe)$"]["name"](' + KARACHI_BBOX + ');',
    'convert scout_candidate ::id=id(), osm_type=type(), latitude=lat(), longitude=lon(), name=t["name"], amenity=t["amenity"], cuisine=t["cuisine"], street=t["addr:street"], suburb=t["addr:suburb"], postcode=t["addr:postcode"], website=t["website"];',
    'out ' + SCOUT_OVERPASS_MAX_RESULTS + ';',
  ].join('\n');
}

/**
 * Match the SCOUT endpoint using the same URL canonicalization as source
 * registration: HTTPS without credentials, trailing path slashes removed,
 * and query/hash ignored. The Owner UI uses this so quota hints stay aligned
 * with the Worker even when a URL is pasted in a semantically equivalent form.
 */
export function isScoutOverpassRegistryUrl(value: unknown): boolean {
  const normalized = normalizeCredentialFreeHttpsUrl(value);
  if (!normalized) return false;
  try {
    const url = new URL(normalized);
    url.pathname = url.pathname.replace(/\/+$/,'');
    url.search = '';
    url.hash = '';
    return url.toString() === SCOUT_OVERPASS_ENDPOINT;
  } catch {
    return false;
  }
}

/**
 * Validate Owner-supplied independent evidence references before they can
 * verify or import a SCOUT candidate. Evidence links are references only; the
 * Worker never fetches them. Still reject private/special-use hosts and the
 * provider's own data pages so the record points to a public independent source.
 */
export function normalizeIndependentScoutEvidenceUrl(value: unknown): string | null {
  const normalized = normalizeCredentialFreeHttpsUrl(value);
  if (!normalized) return null;
  try {
    const hostname = new URL(normalized).hostname.toLowerCase().replace(/\.$/, '');
    if (!isPublicHostname(hostname)) return null;
    if (hostname === 'openstreetmap.org' || hostname.endsWith('.openstreetmap.org') ||
        hostname === 'overpass.private.coffee' || hostname.endsWith('.overpass.private.coffee')) {
      return null;
    }
    return normalized;
  } catch {
    return null;
  }
}

export function isScoutOverpassSource(source: ScoutOverpassSource): boolean {
  return source.adapter_id === SCOUT_OVERPASS_ADAPTER_ID &&
    source.adapter_enabled === 1 &&
    source.status === 'approved' &&
    source.automation_allowed === 1 &&
    source.source_type === 'open_dataset' &&
    source.access_method === 'documented_api' &&
    source.base_url === SCOUT_OVERPASS_ENDPOINT &&
    source.terms_url === SCOUT_OVERPASS_TERMS_URL &&
    !!source.approved_by_member_id &&
    !!source.reviewed_at &&
    !!source.review_notes?.trim() &&
    Number.isInteger(source.rate_limit_per_minute) &&
    source.rate_limit_per_minute === 1 &&
    Number.isInteger(source.daily_limit) &&
    source.daily_limit >= 1 &&
    source.daily_limit <= 10;
}

const SCOUT_JSON_TAG_ALLOWLIST = new Set([
  'osm_type',
  'latitude',
  'longitude',
  'name',
  'amenity',
  'cuisine',
  'street',
  'suburb',
  'postcode',
  'website',
]);

export function parseScoutOverpassJsonResponse(value: unknown): {
  candidates: ScoutOverpassCandidate[];
  rejected_count: number;
} {
  if (!isRecord(value) || !Array.isArray(value.elements)) {
    throw new Error('SCOUT_PROVIDER_JSON_INVALID');
  }
  if (value.elements.length > SCOUT_OVERPASS_MAX_RESULTS) {
    throw new Error('SCOUT_PROVIDER_RESULT_LIMIT_EXCEEDED');
  }

  const candidates: ScoutOverpassCandidate[] = [];
  const seen = new Set<string>();
  let rejected_count = 0;

  for (const element of value.elements) {
    if (!isRecord(element) ||
        element.type !== 'scout_candidate' ||
        !Number.isSafeInteger(element.id) ||
        (element.id as number) < 1 ||
        !isRecord(element.tags)) {
      rejected_count++;
      continue;
    }

    const tags = element.tags;
    if (Object.keys(tags).some((key) => !SCOUT_JSON_TAG_ALLOWLIST.has(key))) {
      rejected_count++;
      continue;
    }

    const providerType = boundedTag(tags, 'osm_type', 12);
    const rawLatitude = boundedTag(tags, 'latitude', 32);
    const rawLongitude = boundedTag(tags, 'longitude', 32);
    const latitude = rawLatitude ? Number(rawLatitude) : Number.NaN;
    const longitude = rawLongitude ? Number(rawLongitude) : Number.NaN;
    const name = boundedTag(tags, 'name', 120);
    const amenity = boundedTag(tags, 'amenity', 24);

    if ((providerType !== 'node' && providerType !== 'way' && providerType !== 'relation') ||
        !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        latitude < KARACHI_BOUNDS.south || latitude > KARACHI_BOUNDS.north ||
        longitude < KARACHI_BOUNDS.west || longitude > KARACHI_BOUNDS.east ||
        !name || (amenity !== 'restaurant' && amenity !== 'cafe')) {
      rejected_count++;
      continue;
    }

    const numericId = element.id as number;
    const providerId = providerType + '/' + String(numericId);
    if (seen.has(providerId)) {
      rejected_count++;
      continue;
    }
    seen.add(providerId);

    candidates.push({
      provider_id: providerId,
      provider_type: providerType,
      name,
      amenity,
      cuisine: boundedTag(tags, 'cuisine'),
      street: boundedTag(tags, 'street'),
      suburb: boundedTag(tags, 'suburb'),
      postcode: boundedTag(tags, 'postcode', 24),
      website_url: safeWebsite(boundedTag(tags, 'website', 500)),
      latitude,
      longitude,
      source_url: 'https://www.openstreetmap.org/' + providerType + '/' + String(numericId),
    });
  }

  if (candidates.length === 0 && rejected_count > 0) {
    throw new Error('SCOUT_PROVIDER_JSON_INVALID');
  }
  return { candidates, rejected_count };
}

export async function fetchScoutOverpassCandidates(
  fetcher: typeof fetch,
): Promise<{ candidates: ScoutOverpassCandidate[]; rejected_count: number; response_bytes: number }> {
  const query = buildScoutOverpassQuery();
  const response = await fetcher(SCOUT_OVERPASS_ENDPOINT, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'accept': 'application/json',
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'user-agent': 'Brandwala-SalesHQ/1.0',
    },
    body: 'data=' + encodeURIComponent(query),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) throw new Error(response.status === 429 ? 'SCOUT_PROVIDER_RATE_LIMITED' : 'SCOUT_PROVIDER_HTTP_ERROR');
  const contentType = (response.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    throw new Error('SCOUT_PROVIDER_CONTENT_TYPE_INVALID');
  }

  const declaredLength = Number(response.headers.get('content-length') || 0);
  if (declaredLength > SCOUT_OVERPASS_MAX_RESPONSE_BYTES) {
    throw new Error('SCOUT_PROVIDER_RESPONSE_TOO_LARGE');
  }

  const reader=response.body?.getReader();
  if(!reader) throw new Error('SCOUT_PROVIDER_BODY_MISSING');
  const chunks:Uint8Array[]=[];
  let responseBytes=0;
  try {
    while(true) {
      const {done,value}=await reader.read();
      if(done) break;
      responseBytes+=value.byteLength;
      if(responseBytes>SCOUT_OVERPASS_MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('SCOUT_PROVIDER_RESPONSE_TOO_LARGE');
      }
      chunks.push(value);
    }
  } catch(error) {
    try { await reader.cancel(); } catch { /* response stream already closed */ }
    if(error instanceof Error && error.message==='SCOUT_PROVIDER_RESPONSE_TOO_LARGE') throw error;
    throw new Error('SCOUT_PROVIDER_READ_FAILED');
  }
  const responseBody=new Uint8Array(responseBytes);
  let responseOffset=0;
  for(const chunk of chunks) {
    responseBody.set(chunk,responseOffset);
    responseOffset+=chunk.byteLength;
  }
  let responseText: string;
  try {
    responseText = new TextDecoder('utf-8', { fatal: true }).decode(responseBody);
  } catch {
    throw new Error('SCOUT_PROVIDER_JSON_INVALID');
  }
  let responseJson: unknown;
  try {
    responseJson = JSON.parse(responseText);
  } catch {
    throw new Error('SCOUT_PROVIDER_JSON_INVALID');
  }

  return { ...parseScoutOverpassJsonResponse(responseJson), response_bytes: responseBytes };
}
