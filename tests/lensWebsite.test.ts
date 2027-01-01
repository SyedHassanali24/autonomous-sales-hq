import { describe, expect, it, vi } from 'vitest';
import {
  inspectLensWebsite,
  LensWebsiteInspectionError,
  validateLensWebsiteTarget,
} from '../src/shared/lensWebsite';

const BASE = 'https://brandwala-lens-fixture.com';

function htmlResponse(html: string, headers: Record<string,string> = {}) {
  return new Response(html, { status:200, headers:{'content-type':'text/html; charset=utf-8', ...headers} });
}

const SAMPLE_HTML = `<!doctype html>
<html><head>
<title>Harbour Cafe | Karachi</title>
<meta name="description" content="A neighbourhood cafe serving breakfast and coffee in Karachi.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta property="og:title" content="Harbour Cafe">
<meta property="og:description" content="Coffee and breakfast in Karachi">
<meta property="og:image" content="https://brandwala-lens-fixture.com/cover.jpg">
<link rel="canonical" href="https://brandwala-lens-fixture.com/">
<meta name="robots" content="index,follow">
<script type="application/ld+json">{"@type":"Restaurant"}</script>
</head><body>
<h1>Fresh food, friendly tables</h1><h2>Our menu</h2>
<img src="/dish.jpg" alt="Breakfast plate"><img src="/interior.jpg">
<a href="https://wa.me/923001234567">WhatsApp</a>
<a href="https://instagram.com/harbourcafe">Instagram</a>
<a href="mailto:hello@brandwala-lens-fixture.com">Email</a>
</body></html>`;

describe('LENS owner-triggered public website inspection', () => {
  it('allows only HTTPS on the exact approved hostname and path', () => {
    expect(validateLensWebsiteTarget(BASE + '/menu', BASE)?.hostname).toBe('brandwala-lens-fixture.com');
    expect(validateLensWebsiteTarget('http://brandwala-lens-fixture.com/', BASE)).toBeNull();
    expect(validateLensWebsiteTarget('https://user:secret@brandwala-lens-fixture.com/', BASE)).toBeNull();
    expect(validateLensWebsiteTarget('https://other.example.com/', BASE)).toBeNull();
    expect(validateLensWebsiteTarget('https://brandwala-lens-fixture.com:8443/', BASE)).toBeNull();
    expect(validateLensWebsiteTarget('https://brandwala-lens-fixture.com/private', BASE + '/public')).toBeNull();
  });

  it('rejects IP literals and non-public host suffixes', () => {
    for (const target of [
      'https://127.0.0.1/',
      'https://2130706433/',
      'https://[::1]/',
      'https://localhost/',
      'https://service.internal/',
      'https://business.example.test/',
    ]) {
      expect(validateLensWebsiteTarget(target, target)).toBeNull();
    }
  });

  it('rejects malformed DNS labels and special-use hostname suffixes', () => {
    for (const target of [
      'https://bad_host.brandwala.com/',
      'https://-bad.brandwala.com/',
      'https://bad-.brandwala.com/',
      'https://brandwala.123/',
      'https://private-service.onion/',
      'https://service.example.arpa/',
      'https://service.internal.alt/',
    ]) {
      expect(validateLensWebsiteTarget(target, target)).toBeNull();
    }
  });

  it('extracts factual page signals without storing or returning raw HTML', async () => {
    const fetcher = vi.fn(async () => htmlResponse(SAMPLE_HTML));
    const report = await inspectLensWebsite(BASE + '/', BASE, fetcher, () => new Date('2026-12-22T05:00:00.000Z'));
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(report).toMatchObject({
      requested_url: BASE + '/',
      final_url: BASE + '/',
      http_status: 200,
      title: 'Harbour Cafe | Karachi',
      description: 'A neighbourhood cafe serving breakfast and coffee in Karachi.',
      canonical_url: BASE + '/',
      headings: ['Fresh food, friendly tables', 'Our menu'],
      has_mobile_viewport: true,
      has_structured_data: true,
      has_open_graph: {title:true,description:true,image:true},
      h1_count: 1,
      image_count: 2,
      images_without_alt: 1,
      has_contact_link: true,
      has_whatsapp_link: true,
      social_platforms: ['instagram'],
      noindex: false,
      fetched_at: '2026-12-22T05:00:00.000Z',
    });
    expect(JSON.stringify(report)).not.toContain('hello@');
    expect(JSON.stringify(report)).not.toContain('923001234567');
    expect(JSON.stringify(report)).not.toContain('<html>');
  });

  it('follows at most two redirects but never leaves the approved origin', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(null, {status:302,headers:{location:'/menu'}}))
      .mockResolvedValueOnce(htmlResponse(SAMPLE_HTML));
    const report = await inspectLensWebsite(BASE + '/', BASE, fetcher);
    expect(report.final_url).toBe(BASE + '/menu');
    expect(fetcher).toHaveBeenCalledTimes(2);

    const externalRedirect = vi.fn(async () => new Response(null, {status:302,headers:{location:'https://other.example.com/collect'}}));
    await expect(inspectLensWebsite(BASE + '/', BASE, externalRedirect))
      .rejects.toMatchObject({code:'LENS_REDIRECT_BLOCKED'});
    expect(externalRedirect).toHaveBeenCalledTimes(1);
  });

  it('rejects unsupported content types and non-200 responses', async () => {
    await expect(inspectLensWebsite(BASE + '/', BASE, async () => new Response('plain text', {
      status:200,headers:{'content-type':'text/plain'},
    }))).rejects.toMatchObject({code:'LENS_UNSUPPORTED_CONTENT_TYPE',httpStatus:415});
    await expect(inspectLensWebsite(BASE + '/', BASE, async () => new Response('not found', {
      status:404,headers:{'content-type':'text/html'},
    }))).rejects.toMatchObject({code:'LENS_HTTP_STATUS'});
  });

  it('rejects declared or streamed pages over 256 KiB', async () => {
    await expect(inspectLensWebsite(BASE + '/', BASE, async () => new Response('x', {
      status:200,headers:{'content-type':'text/html','content-length':String(300*1024)},
    }))).rejects.toMatchObject({code:'LENS_PAGE_TOO_LARGE',httpStatus:413});
    const large = 'x'.repeat(300*1024);
    await expect(inspectLensWebsite(BASE + '/', BASE, async () => htmlResponse(large)))
      .rejects.toMatchObject({code:'LENS_PAGE_TOO_LARGE',httpStatus:413});
  });

  it('fails closed when the fetcher times out or fails', async () => {
    await expect(inspectLensWebsite(BASE + '/', BASE, async () => { throw new Error('timeout'); }))
      .rejects.toMatchObject({code:'LENS_FETCH_FAILED',httpStatus:504});
  });

  it('reports noindex and missing mobile metadata as warnings', async () => {
    const report = await inspectLensWebsite(BASE + '/', BASE, async () => htmlResponse(
      '<html><head><meta name="robots" content="noindex,nofollow"></head><body><h1>Menu</h1></body></html>',
    ));
    expect(report.noindex).toBe(true);
    expect(report.has_mobile_viewport).toBe(false);
    expect(report.h1_count).toBe(1);
    expect(report.has_open_graph).toEqual({title:false,description:false,image:false});
    expect(report.observations).toContain('No mobile viewport declaration found.');
    expect(report.warnings).toContain('The page indicates that search indexing is disabled.');
    expect(report.warnings).toContain('No mobile viewport declaration found.');
  });
});
