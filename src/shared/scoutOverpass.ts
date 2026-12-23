import { normalizeCredentialFreeHttpsUrl } from './sources';

export const SCOUT_OVERPASS_ADAPTER_ID = 'osm_overpass_private_coffee_v1';
export const SCOUT_OVERPASS_ENDPOINT = 'https://overpass.private.coffee/api/interpreter';
export const SCOUT_OVERPASS_TERMS_URL = 'https://overpass.private.coffee/';
export const SCOUT_OSM_ATTRIBUTION_URL = 'https://www.openstreetmap.org/copyright';
export const SCOUT_OVERPASS_MAX_RESULTS = 50;
export const SCOUT_OVERPASS_MAX_RESPONSE_BYTES = 1_000_000;

// A deliberately broad, fixed Karachi metro window. It is a search window,
// not a legal or municipal boundary and every returned record remains unverified.
const KARACHI_BBOX = '24.759555817,66.652885437,25.6510581344,67.5849169905';
const KARACHI_BOUNDS = {
  south:24.759555817,
  west:66.652885437,
  north:25.6510581344,
  east:67.5849169905,
} as const;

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
    '[out:csv(::type,::id,::lat,::lon,name,amenity,cuisine,"addr:street","addr:suburb","addr:postcode",website;true;"\\t")][timeout:20];',
    'nwr["amenity"~"^(restaurant|cafe)$"]["name"](' + KARACHI_BBOX + ');',
    'out center ' + SCOUT_OVERPASS_MAX_RESULTS + ';',
  ].join('\n');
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
    source.rate_limit_per_minute >= 1 &&
    Number.isInteger(source.daily_limit) &&
    source.daily_limit >= 1;
}

function boundedCsvField(value: string, max = 160): string | null {
  const normalized = value.trim().replace(/\s+/g, ' ');
  return normalized && normalized.length <= max ? normalized : null;
}

const SCOUT_CSV_HEADER = '@type\t@id\t@lat\t@lon\tname\tamenity\tcuisine\taddr:street\taddr:suburb\taddr:postcode\twebsite';

export function parseScoutOverpassCsvResponse(value: unknown): {
  candidates: ScoutOverpassCandidate[];
  rejected_count: number;
} {
  if (typeof value !== 'string') throw new Error('SCOUT_PROVIDER_CSV_INVALID');
  const normalized = value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized.trim()) throw new Error('SCOUT_PROVIDER_CSV_INVALID');

  const rows = normalized.split('\n');
  if (rows[rows.length - 1] === '') rows.pop();
  if (rows[0] !== SCOUT_CSV_HEADER) throw new Error('SCOUT_PROVIDER_CSV_INVALID');

  const dataRows = rows.slice(1);
  if (dataRows.length > SCOUT_OVERPASS_MAX_RESULTS) {
    throw new Error('SCOUT_PROVIDER_RESULT_LIMIT_EXCEEDED');
  }

  const candidates: ScoutOverpassCandidate[] = [];
  const seen = new Set<string>();
  let rejected_count = 0;

  for (const row of dataRows) {
    // TSV is requested with a fixed, explicit field list. Reject rows containing
    // unexpected tabs/newlines rather than shifting fields into the wrong column.
    const columns = row.split('\t');
    if (columns.length !== 11) {
      rejected_count++;
      continue;
    }

    const [rawType, rawId, rawLatitude, rawLongitude, rawName, rawAmenity,
      rawCuisine, rawStreet, rawSuburb, rawPostcode, rawWebsite] = columns;
    if (!['node', 'way', 'relation'].includes(rawType) ||
        !/^[1-9]\d*$/.test(rawId)) {
      rejected_count++;
      continue;
    }

    const numericId = Number(rawId);
    const latitude = Number(rawLatitude);
    const longitude = Number(rawLongitude);
    const name = boundedCsvField(rawName, 120);
    const amenity = rawAmenity.trim();
    if (!Number.isSafeInteger(numericId) ||
        !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        latitude < KARACHI_BOUNDS.south || latitude > KARACHI_BOUNDS.north ||
        longitude < KARACHI_BOUNDS.west || longitude > KARACHI_BOUNDS.east ||
        !name || (amenity !== 'restaurant' && amenity !== 'cafe')) {
      rejected_count++;
      continue;
    }

    const providerType = rawType as ScoutOverpassCandidate['provider_type'];
    const providerId = providerType + '/' + rawId;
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
      cuisine: boundedCsvField(rawCuisine),
      street: boundedCsvField(rawStreet),
      suburb: boundedCsvField(rawSuburb),
      postcode: boundedCsvField(rawPostcode, 24),
      website_url: safeWebsite(boundedCsvField(rawWebsite, 500)),
      latitude,
      longitude,
      source_url: 'https://www.openstreetmap.org/' + providerType + '/' + rawId,
    });
  }

  if (candidates.length === 0 && rejected_count > 0) {
    throw new Error('SCOUT_PROVIDER_CSV_INVALID');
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
      'accept': 'text/csv, text/plain;q=0.9',
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'user-agent': 'Brandwala-SalesHQ/1.0 (+https://github.com/SyedHassanali24/autonomous-sales-hq)',
    },
    body: 'data=' + encodeURIComponent(query),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) throw new Error(response.status === 429 ? 'SCOUT_PROVIDER_RATE_LIMITED' : 'SCOUT_PROVIDER_HTTP_ERROR');
  const contentType = (response.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase();
  if (!['text/csv', 'text/plain', 'application/csv'].includes(contentType)) {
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
  const responseText=new TextDecoder().decode(responseBody);

  return { ...parseScoutOverpassCsvResponse(responseText), response_bytes: responseBytes };
}
