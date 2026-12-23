import { describe, expect, it, vi } from 'vitest';
import {
  buildScoutOverpassQuery,
  fetchScoutOverpassCandidates,
  isScoutOverpassSource,
  parseScoutOverpassCsvResponse,
  SCOUT_OSM_ATTRIBUTION_URL,
  SCOUT_OVERPASS_ADAPTER_ID,
  SCOUT_OVERPASS_ENDPOINT,
  SCOUT_OVERPASS_MAX_RESULTS,
  SCOUT_OVERPASS_TERMS_URL,
  type ScoutOverpassSource,
} from '../src/shared/scoutOverpass';

const makeSource=(overrides:Partial<ScoutOverpassSource> = {}):ScoutOverpassSource=>({
  id:'osm-overpass',
  name:'OpenStreetMap via Private.coffee Overpass',
  base_url:SCOUT_OVERPASS_ENDPOINT,
  terms_url:SCOUT_OVERPASS_TERMS_URL,
  source_type:'open_dataset',
  access_method:'documented_api',
  status:'approved',
  automation_allowed:1,
  adapter_id:SCOUT_OVERPASS_ADAPTER_ID,
  adapter_enabled:1,
  rate_limit_per_minute:1,
  daily_limit:10,
  approved_by_member_id:'owner-1',
  reviewed_at:'2026-12-22T10:00:00.000Z',
  review_notes:'Owner reviewed provider Terms, commercial use, usage limits, privacy and attribution.',
  ...overrides,
});

const fixture=[
  '@type\t@id\t@lat\t@lon\tname\tamenity\tcuisine\taddr:street\taddr:suburb\taddr:postcode\twebsite',
  'node\t101\t24.86\t67.01\tKarachi Cafe\tcafe\tcoffee_shop\t\tClifton\t\thttps://cafe.example.test',
  'way\t202\t24.90\t67.05\tHarbour Restaurant\trestaurant\t\tSea View Road\t\t75500\t',
  'relation\t303\t24.88\t67.02\tUnsafe Website Cafe\tcafe\t\t\t\t\thttps://user:secret@unsafe.example.test',
  'node\t404\t24.80\t67.00\t\trestaurant\t\t\t\t\t',
].join('\n')+'\n';

describe('SCOUT OpenStreetMap Overpass adapter',()=>{
  it('requests only allowlisted business fields and centre coordinates, never the full OSM tag set',()=>{
    const query=buildScoutOverpassQuery();
    expect(query).toContain('[out:csv(');
    expect(query).toContain('::type,::id,::lat,::lon,name,amenity,cuisine');
    expect(query).toContain('"addr:street","addr:suburb","addr:postcode",website');
    expect(query).toContain('true;"\\t"');
    expect(query).toContain('nwr["amenity"~"^(restaurant|cafe)$"]["name"]');
    expect(query).toContain('out center 50');
    expect(query).not.toContain('out center tags');
    for(const privateField of ['phone','email','contact:','opening_hours','operator']) {
      expect(query).not.toContain(privateField);
    }
    expect(SCOUT_OVERPASS_MAX_RESULTS).toBe(50);
  });

  it('requires exact provider endpoint, Terms, adapter ID, explicit enable and owner API approval',()=>{
    expect(isScoutOverpassSource(makeSource())).toBe(true);
    for(const override of [
      {adapter_enabled:0},
      {adapter_id:'another_adapter'},
      {status:'under_review'},
      {status:'blocked'},
      {automation_allowed:0},
      {access_method:'manual_research'},
      {source_type:'directory'},
      {base_url:'https://overpass-api.de/api/interpreter'},
      {terms_url:'https://example.test/terms'},
      {approved_by_member_id:null},
      {reviewed_at:null},
      {review_notes:''},
      {daily_limit:0},
    ] as Partial<ScoutOverpassSource>[]) {
      expect(isScoutOverpassSource(makeSource(override))).toBe(false);
    }
  });

  it('parses only the requested business-level fields and excludes phone/email/contact fields',()=>{
    const parsed=parseScoutOverpassCsvResponse(fixture);
    expect(parsed).toMatchObject({rejected_count:1});
    expect(parsed.candidates).toHaveLength(3);
    expect(parsed.candidates[0]).toMatchObject({
      provider_id:'node/101',
      name:'Karachi Cafe',
      amenity:'cafe',
      cuisine:'coffee_shop',
      suburb:'Clifton',
      website_url:'https://cafe.example.test/',
      source_url:'https://www.openstreetmap.org/node/101',
      latitude:24.86,
      longitude:67.01,
    });
    expect(parsed.candidates[1]).toMatchObject({
      provider_id:'way/202',
      name:'Harbour Restaurant',
      street:'Sea View Road',
      postcode:'75500',
      latitude:24.9,
      longitude:67.05,
    });
    expect(parsed.candidates[1]).not.toHaveProperty('phone');
    expect(parsed.candidates[1]).not.toHaveProperty('email');
    expect(parsed.candidates[2].website_url).toBeNull();
  });

  it('rejects malformed payloads, excessive results, invalid coordinates, duplicates and shifted TSV columns',()=>{
    expect(()=>parseScoutOverpassCsvResponse({})).toThrow('SCOUT_PROVIDER_CSV_INVALID');
    expect(()=>parseScoutOverpassCsvResponse([
      '@type\t@id\t@lat\t@lon\tname\tamenity\tcuisine\taddr:street\taddr:suburb\taddr:postcode\twebsite',
      ...Array.from({length:51},(_,i)=>
        ['node',String(i+1),'24.86','67.01','Cafe '+i,'cafe','','','','',''].join('\t'),
      ),
    ].join('\n'))).toThrow('SCOUT_PROVIDER_RESULT_LIMIT_EXCEEDED');
    expect(parseScoutOverpassCsvResponse('@type\t@id\t@lat\t@lon\tname\tamenity\tcuisine\taddr:street\taddr:suburb\taddr:postcode\twebsite')).toMatchObject({candidates:[],rejected_count:0});
    expect(()=>parseScoutOverpassCsvResponse('')).toThrow('SCOUT_PROVIDER_CSV_INVALID');

    const parsed=parseScoutOverpassCsvResponse([
      '@type\t@id\t@lat\t@lon\tname\tamenity\tcuisine\taddr:street\taddr:suburb\taddr:postcode\twebsite',
      'node\t1\t91\t67\tBad Coordinate\tcafe\t\t\t\t\t',
      'node\t2\t24.86\t67.01\tValid Cafe\tcafe\t\t\t\t\t',
      'node\t2\t24.86\t67.01\tDuplicate Cafe\tcafe\t\t\t\t\t',
      'node\t3\t31.5\t74.3\tOutside Karachi Window\trestaurant\t\t\t\t\t',
      'node\t4\t24.86\t67.01\tCafe\tcafe\textra\tcolumns\tare\tnot\taccepted\textra',
    ].join('\n'));
    expect(parsed.candidates).toHaveLength(1);
    expect(parsed.rejected_count).toBe(4);
    expect(()=>parseScoutOverpassCsvResponse('not-a-valid-overpass-csv-response')).toThrow('SCOUT_PROVIDER_CSV_INVALID');
  });

  it('sends only a fixed HTTPS POST, forbids redirects and enforces the bounded CSV response',async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValue(new Response(fixture,{
      status:200,headers:{'content-type':'text/csv; charset=utf-8','content-length':'400'},
    }));
    const result=await fetchScoutOverpassCandidates(fetcher);
    expect(result.candidates).toHaveLength(3);
    expect(result.response_bytes).toBeGreaterThan(0);
    expect(fetcher).toHaveBeenCalledOnce();
    const [url,init]=fetcher.mock.calls[0];
    expect(url).toBe(SCOUT_OVERPASS_ENDPOINT);
    expect(init).toMatchObject({method:'POST',redirect:'error'});
    expect((init?.headers as Record<string,string>)['accept']).toBe('text/csv, text/plain;q=0.9');
    expect((init?.headers as Record<string,string>)['user-agent']).toContain('Brandwala-SalesHQ');
    expect(String(init?.body)).toContain('data=');
    expect(String(init?.body)).not.toMatch(/phone|email|contact:/i);
    expect(SCOUT_OSM_ATTRIBUTION_URL).toBe('https://www.openstreetmap.org/copyright');
  });

  it('fails closed on provider errors, redirects, JSON/HTML content and oversized responses',async()=>{
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('nope',{status:429}),
    ))).rejects.toThrow('SCOUT_PROVIDER_RATE_LIMITED');
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('redirect',{status:302,headers:{location:'https://elsewhere.test/'} }),
    ))).rejects.toThrow('SCOUT_PROVIDER_HTTP_ERROR');
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{}',{status:200,headers:{'content-type':'application/json'}}),
    ))).rejects.toThrow('SCOUT_PROVIDER_CONTENT_TYPE_INVALID');
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('<html/>',{status:200,headers:{'content-type':'text/html'}}),
    ))).rejects.toThrow('SCOUT_PROVIDER_CONTENT_TYPE_INVALID');
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('x'.repeat(100),{status:200,headers:{'content-type':'text/csv','content-length':'1000001'}}),
    ))).rejects.toThrow('SCOUT_PROVIDER_RESPONSE_TOO_LARGE');

    let cancelled=false;
    const oversizedStream=new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('x'.repeat(1_000_001)));
      },
      cancel() { cancelled=true; },
    });
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response(oversizedStream,{status:200,headers:{'content-type':'text/csv'}}),
    ))).rejects.toThrow('SCOUT_PROVIDER_RESPONSE_TOO_LARGE');
    expect(cancelled).toBe(true);
  });
});
