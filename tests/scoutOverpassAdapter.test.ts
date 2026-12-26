import { describe, expect, it, vi } from 'vitest';
import {
  buildScoutOverpassQuery,
  fetchScoutOverpassCandidates,
  isScoutOverpassSource,
  isScoutOverpassRegistryUrl,
  normalizeIndependentScoutEvidenceUrl,
  parseScoutOverpassJsonResponse,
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

const element=(id:number,tags:Record<string,unknown>)=>({
  type:'scout_candidate',
  id,
  tags,
});
const fixture={
  version:0.6,
  generator:'Overpass API',
  osm3s:{timestamp_osm_base:'2026-12-23T00:00:00Z'},
  elements:[
    element(101,{osm_type:'node',latitude:'24.86',longitude:'67.01',name:'Karachi Cafe',amenity:'cafe',cuisine:'coffee_shop',suburb:'Clifton',website:'https://cafe.example.test'}),
    element(202,{osm_type:'way',latitude:'24.90',longitude:'67.05',name:'Harbour Restaurant',amenity:'restaurant',street:'Sea View Road',postcode:'75500'}),
    element(303,{osm_type:'relation',latitude:'24.88',longitude:'67.02',name:'Unsafe Website Cafe',amenity:'cafe',website:'https://user:secret@unsafe.example.test'}),
    element(404,{osm_type:'node',latitude:'24.80',longitude:'67.00',name:'',amenity:'restaurant'}),
  ],
};

describe('SCOUT OpenStreetMap Overpass adapter',()=>{
  it('requests JSON with an exact server-side allowlist and never serializes all OSM tags',()=>{
    const query=buildScoutOverpassQuery();
    expect(query).toContain('[out:json][timeout:20];');
    expect(query).toContain('nwr["amenity"~"^(restaurant|cafe)$"]["name"]');
    expect(query).toContain('(24.759555817,66.652885437,25.6510581344,67.5849169905);');
    expect(query).toContain('convert scout_candidate');
    expect(query).toContain('::id=id()');
    expect(query).toContain('osm_type=type()');
    expect(query).toContain('latitude=lat()');
    expect(query).toContain('longitude=lon()');
    for(const tag of ['name','amenity','cuisine','addr:street','addr:suburb','addr:postcode','website']) {
      expect(query).toContain('t["'+tag+'"]');
    }
    expect(query).toContain('out 50');
    expect(query).not.toContain(':: =');
    for(const privateField of ['phone','email','contact:','opening_hours','operator']) {
      expect(query).not.toContain(privateField);
    }
    expect(query).not.toContain('[out:csv');
    expect(SCOUT_OVERPASS_MAX_RESULTS).toBe(50);
  });

  it('accepts only public credential-free HTTPS URLs independent of the SCOUT provider',()=>{
    expect(normalizeIndependentScoutEvidenceUrl('https://business.example.com/about')).toBe('https://business.example.com/about');
    expect(normalizeIndependentScoutEvidenceUrl('HTTPS://WWW.BRANDWALA.COM/contact')).toBe('https://www.brandwala.com/contact');

    for(const value of [
      'http://business.example.com/about',
      'https://user:secret@business.example.com/about',
      'https://localhost/about',
      'https://127.0.0.1/about',
      'https://10.0.0.1/about',
      'https://[::1]/about',
      'https://service.internal/about',
      'https://business.example.test/about',
      'https://openstreetmap.org/node/101',
      'https://www.openstreetmap.org/node/101',
      'https://overpass.private.coffee/about',
      'https://api.overpass.private.coffee/about',
      'not a URL',
      null,
    ]) {
      expect(normalizeIndependentScoutEvidenceUrl(value)).toBeNull();
    }
  });

  it('matches SCOUT endpoint using the same URL normalization as source registration',()=>{
    for(const value of [
      SCOUT_OVERPASS_ENDPOINT,
      SCOUT_OVERPASS_ENDPOINT+'/',
      'HTTPS://OVERPASS.PRIVATE.COFFEE:443/api/interpreter/?source=owner#quota',
    ]) {
      expect(isScoutOverpassRegistryUrl(value)).toBe(true);
    }

    for(const value of [
      'http://overpass.private.coffee/api/interpreter',
      'https://user:secret@overpass.private.coffee/api/interpreter',
      'https://overpass.private.coffee.evil.example/api/interpreter',
      'https://overpass.private.coffee/api/other',
      'not a URL',
      null,
    ]) {
      expect(isScoutOverpassRegistryUrl(value)).toBe(false);
    }
  });

  it('requires exact provider endpoint, Terms, adapter ID, explicit enable and owner API approval',()=>{
    expect(isScoutOverpassSource(makeSource())).toBe(true);
    for(const override of [
      {adapter_enabled:0},{adapter_id:'another_adapter'},{status:'under_review'},
      {status:'blocked'},{automation_allowed:0},{access_method:'manual_research'},
      {source_type:'directory'},{base_url:'https://overpass-api.de/api/interpreter'},
      {terms_url:'https://example.test/terms'},{approved_by_member_id:null},
      {reviewed_at:null},{review_notes:''},{daily_limit:0},{daily_limit:11},{daily_limit:1001},
      {rate_limit_per_minute:0},{rate_limit_per_minute:2},{rate_limit_per_minute:61},
    ] as Partial<ScoutOverpassSource>[]) {
      expect(isScoutOverpassSource(makeSource(override))).toBe(false);
    }
  });

  it('accepts the enforced runtime quota boundaries and rejects non-integer or non-finite quotas',()=>{
    expect(isScoutOverpassSource(makeSource({rate_limit_per_minute:1,daily_limit:1}))).toBe(true);
    expect(isScoutOverpassSource(makeSource({rate_limit_per_minute:1,daily_limit:10}))).toBe(true);
    expect(isScoutOverpassSource(makeSource({rate_limit_per_minute:2,daily_limit:10}))).toBe(false);
    expect(isScoutOverpassSource(makeSource({rate_limit_per_minute:1,daily_limit:11}))).toBe(false);

    for(const override of [
      {rate_limit_per_minute:1.5},{rate_limit_per_minute:Number.NaN},
      {rate_limit_per_minute:Number.POSITIVE_INFINITY},{rate_limit_per_minute:Number.NEGATIVE_INFINITY},
      {daily_limit:1.5},{daily_limit:Number.NaN},
      {daily_limit:Number.POSITIVE_INFINITY},{daily_limit:Number.NEGATIVE_INFINITY},
    ] as Partial<ScoutOverpassSource>[]) {
      expect(isScoutOverpassSource(makeSource(override))).toBe(false);
    }
  });

  it('parses only JSON allowlisted business fields and excludes phone/email/contact metadata',()=>{
    const parsed=parseScoutOverpassJsonResponse(fixture);
    expect(parsed).toMatchObject({rejected_count:1});
    expect(parsed.candidates).toHaveLength(3);
    expect(parsed.candidates[0]).toMatchObject({
      provider_id:'node/101',name:'Karachi Cafe',amenity:'cafe',cuisine:'coffee_shop',
      suburb:'Clifton',website_url:'https://cafe.example.test/',
      source_url:'https://www.openstreetmap.org/node/101',latitude:24.86,longitude:67.01,
    });
    expect(parsed.candidates[1]).toMatchObject({
      provider_id:'way/202',name:'Harbour Restaurant',street:'Sea View Road',
      postcode:'75500',latitude:24.9,longitude:67.05,
    });
    expect(parsed.candidates[1]).not.toHaveProperty('phone');
    expect(parsed.candidates[1]).not.toHaveProperty('email');
    expect(parsed.candidates[2].website_url).toBeNull();
  });

  it('accepts the four inclusive Karachi metro bounds and rejects coordinates just outside every edge',()=>{
    const parsed=parseScoutOverpassJsonResponse({elements:[
      element(201,{osm_type:'node',latitude:'24.759555817',longitude:'66.652885437',name:'Southwest Boundary Cafe',amenity:'cafe'}),
      element(202,{osm_type:'node',latitude:'24.759555817',longitude:'67.5849169905',name:'Southeast Boundary Cafe',amenity:'cafe'}),
      element(203,{osm_type:'node',latitude:'25.6510581344',longitude:'66.652885437',name:'Northwest Boundary Cafe',amenity:'cafe'}),
      element(204,{osm_type:'node',latitude:'25.6510581344',longitude:'67.5849169905',name:'Northeast Boundary Cafe',amenity:'cafe'}),
      element(205,{osm_type:'node',latitude:'24.759554817',longitude:'67.01',name:'South Outside Cafe',amenity:'cafe'}),
      element(206,{osm_type:'node',latitude:'25.6510591344',longitude:'67.01',name:'North Outside Cafe',amenity:'cafe'}),
      element(207,{osm_type:'node',latitude:'25.0',longitude:'66.652884437',name:'West Outside Cafe',amenity:'cafe'}),
      element(208,{osm_type:'node',latitude:'25.0',longitude:'67.5849179905',name:'East Outside Cafe',amenity:'cafe'}),
    ]});

    expect(parsed.candidates.map(candidate=>candidate.provider_id)).toEqual([
      'node/201','node/202','node/203','node/204',
    ]);
    expect(parsed.rejected_count).toBe(4);
    expect(parsed.candidates.map(candidate=>[candidate.latitude,candidate.longitude])).toEqual([
      [24.759555817,66.652885437],
      [24.759555817,67.5849169905],
      [25.6510581344,66.652885437],
      [25.6510581344,67.5849169905],
    ]);
  });

  it('keeps embedded tabs and newlines inside JSON string values without creating extra records',()=>{
    const parsed=parseScoutOverpassJsonResponse({elements:[element(808,{
      osm_type:'node',latitude:'24.86',longitude:'67.01',name:'Cafe\tNorth\nWing',amenity:'cafe',
    })]});
    expect(parsed.candidates).toHaveLength(1);
    expect(parsed.candidates[0].name).toBe('Cafe North Wing');
  });

  it('rejects malformed JSON envelopes, unexpected tags, excessive results, invalid coordinates and duplicates',()=>{
    expect(()=>parseScoutOverpassJsonResponse(null)).toThrow('SCOUT_PROVIDER_JSON_INVALID');
    expect(()=>parseScoutOverpassJsonResponse({elements:'not-an-array'})).toThrow('SCOUT_PROVIDER_JSON_INVALID');
    expect(()=>parseScoutOverpassJsonResponse({elements:[element(1,{phone:'03331234567'})]})).toThrow('SCOUT_PROVIDER_JSON_INVALID');
    expect(()=>parseScoutOverpassJsonResponse({elements:Array.from({length:51},(_,i)=>element(i+1,{
      osm_type:'node',latitude:'24.86',longitude:'67.01',name:'Cafe '+i,amenity:'cafe',
    }))})).toThrow('SCOUT_PROVIDER_RESULT_LIMIT_EXCEEDED');

    const parsed=parseScoutOverpassJsonResponse({elements:[
      element(1,{osm_type:'node',latitude:'91',longitude:'67',name:'Bad Coordinate',amenity:'cafe'}),
      element(2,{osm_type:'node',latitude:'24.86',longitude:'67.01',name:'Valid Cafe',amenity:'cafe'}),
      element(2,{osm_type:'node',latitude:'24.86',longitude:'67.01',name:'Duplicate Cafe',amenity:'cafe'}),
      element(3,{osm_type:'node',latitude:'31.5',longitude:'74.3',name:'Outside Karachi Window',amenity:'restaurant'}),
      element(4,{osm_type:'node',latitude:'24.86',longitude:'67.01',name:'Cafe',amenity:'cafe',phone:'unrequested'}),
    ]});
    expect(parsed.candidates).toHaveLength(1);
    expect(parsed.rejected_count).toBe(4);
    expect(()=>parseScoutOverpassJsonResponse({elements:[{type:'scout_candidate',id:0,tags:{}}]}))
      .toThrow('SCOUT_PROVIDER_JSON_INVALID');
  });

  it('sends only a fixed HTTPS POST, forbids redirects and enforces bounded JSON response size',async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(fixture),{
      status:200,headers:{'content-type':'application/json; charset=utf-8','content-length':'900'},
    }));
    const result=await fetchScoutOverpassCandidates(fetcher);
    expect(result.candidates).toHaveLength(3);
    expect(result.response_bytes).toBeGreaterThan(0);
    expect(fetcher).toHaveBeenCalledOnce();
    const [url,init]=fetcher.mock.calls[0];
    expect(url).toBe(SCOUT_OVERPASS_ENDPOINT);
    expect(init).toMatchObject({method:'POST',redirect:'error'});
    expect((init?.headers as Record<string,string>)['accept']).toBe('application/json');
    const userAgent=(init?.headers as Record<string,string>)['user-agent'];
    expect(userAgent).toBe('Brandwala-SalesHQ/1.0');
    expect(userAgent).not.toContain('github.com');
    expect(userAgent).not.toContain('@');
    expect(String(init?.body)).toContain('data=');
    expect(String(init?.body)).not.toMatch(/phone|email|contact:/i);
    expect(SCOUT_OSM_ATTRIBUTION_URL).toBe('https://www.openstreetmap.org/copyright');
  });

  it('fails closed on provider errors, redirects, non-JSON responses and oversized responses',async()=>{
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(new Response('nope',{status:429})))
      ).rejects.toThrow('SCOUT_PROVIDER_RATE_LIMITED');
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('redirect',{status:302,headers:{location:'https://elsewhere.test/'} })
    ))).rejects.toThrow('SCOUT_PROVIDER_HTTP_ERROR');
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('{}',{status:200,headers:{'content-type':'text/plain'}})
    ))).rejects.toThrow('SCOUT_PROVIDER_CONTENT_TYPE_INVALID');
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('<html/>',{status:200,headers:{'content-type':'text/html'}})
    ))).rejects.toThrow('SCOUT_PROVIDER_CONTENT_TYPE_INVALID');
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('x'.repeat(100),{status:200,headers:{'content-type':'application/json','content-length':'1000001'}})
    ))).rejects.toThrow('SCOUT_PROVIDER_RESPONSE_TOO_LARGE');

    let cancelled=false;
    const oversizedStream=new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new TextEncoder().encode('x'.repeat(1_000_001))); },
      cancel() { cancelled=true; },
    });
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response(oversizedStream,{status:200,headers:{'content-type':'application/json'}})
    ))).rejects.toThrow('SCOUT_PROVIDER_RESPONSE_TOO_LARGE');
    expect(cancelled).toBe(true);

    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response('not-json',{status:200,headers:{'content-type':'application/json'}})
    ))).rejects.toThrow('SCOUT_PROVIDER_JSON_INVALID');

    const invalidUtf8 = new Uint8Array([
      ...new TextEncoder().encode('{"elements":[],"noise":"'),
      0xff,
      ...new TextEncoder().encode('"}'),
    ]);
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response(invalidUtf8,{status:200,headers:{'content-type':'application/json'}})
    ))).rejects.toThrow('SCOUT_PROVIDER_JSON_INVALID');

    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null,{status:200,headers:{'content-type':'application/json'}})
    ))).rejects.toThrow('SCOUT_PROVIDER_BODY_MISSING');

    const failedStream=new ReadableStream<Uint8Array>({
      start(controller) { controller.error(new Error('upstream connection reset')); },
    });
    await expect(fetchScoutOverpassCandidates(vi.fn<typeof fetch>().mockResolvedValue(
      new Response(failedStream,{status:200,headers:{'content-type':'application/json'}})
    ))).rejects.toThrow('SCOUT_PROVIDER_READ_FAILED');

  });
});
