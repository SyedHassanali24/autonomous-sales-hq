export type LensWebsiteInspection = {
  fetched_at: string;
  requested_url: string;
  final_url: string;
  http_status: number;
  title: string | null;
  description: string | null;
  canonical_url: string | null;
  headings: string[];
  has_mobile_viewport: boolean;
  has_structured_data: boolean;
  has_open_graph?: { title: boolean; description: boolean; image: boolean };
  h1_count?: number;
  image_count?: number;
  images_without_alt?: number;
  has_contact_link: boolean;
  has_whatsapp_link: boolean;
  social_platforms: string[];
  noindex: boolean;
  page_bytes: number;
  warnings: string[];
  observations?: string[];
};

export class LensWebsiteInspectionError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly httpStatus = 502,
  ) {
    super(message);
    this.name = 'LensWebsiteInspectionError';
  }
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const MAX_PAGE_BYTES = 256 * 1024;
const MAX_REDIRECTS = 2;
const REQUEST_TIMEOUT_MS = 7_000;
const DISALLOWED_SUFFIXES = ['.localhost', '.local', '.internal', '.test', '.invalid', '.example', '.onion', '.arpa', '.alt'];

function isIpLiteral(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host.includes(':')) return true;
  if (/^\d+(?:\.\d+){0,3}$/.test(host)) return true;
  return false;
}

function isPublicHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (!host || !host.includes('.') || isIpLiteral(host)) return false;
  if (host === 'localhost' || DISALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return false;
  const labels = host.split('.');
  if (host.length > 253 || labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) return false;
  // Public DNS hostnames must end in a named (not numeric-only) top-level label.
  if (!/[a-z]/.test(labels[labels.length - 1])) return false;
  return true;
}

/** Only HTTPS URLs on the exact owner-approved hostname and approved path prefix are eligible. */
export function validateLensWebsiteTarget(rawUrl: string, approvedBaseUrl: string): URL | null {
  try {
    const target = new URL(rawUrl);
    const approved = new URL(approvedBaseUrl);
    if (target.protocol !== 'https:' || approved.protocol !== 'https:') return null;
    if (target.username || target.password || approved.username || approved.password) return null;
    if ((target.port && target.port !== '443') || (approved.port && approved.port !== '443')) return null;
    if (!isPublicHostname(target.hostname) || !isPublicHostname(approved.hostname)) return null;
    if (target.hostname.toLowerCase() !== approved.hostname.toLowerCase()) return null;
    const approvedPath = approved.pathname.replace(/\/+$/, '');
    if (approvedPath && approvedPath !== '/' &&
        target.pathname !== approvedPath &&
        !target.pathname.startsWith(approvedPath + '/')) return null;
    target.hash = '';
    return target;
  } catch {
    return null;
  }
}

function decodeHtml(value: string): string {
  return value
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_match, code: string) => {
      const point = Number(code);
      return Number.isFinite(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, code: string) => {
      const point = Number.parseInt(code, 16);
      return Number.isFinite(point) && point >= 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
    });
}

function plainText(fragment: string, maxLength: number): string {
  return decodeHtml(fragment
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim())
    .slice(0, maxLength);
}

function attributes(tag: string): Record<string, string> {
  const result: Record<string, string> = {};
  const pattern = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+))/g;
  for (const match of tag.matchAll(pattern)) {
    result[match[1].toLowerCase()] = decodeHtml(match[2] ?? match[3] ?? match[4] ?? '');
  }
  return result;
}

function readMeta(html: string, name: string): string | null {
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(match[0]);
    if ((attrs.name || '').toLowerCase() === name.toLowerCase() ||
        (attrs.property || '').toLowerCase() === name.toLowerCase()) {
      const value = attrs.content?.trim();
      if (value) return plainText(value, 300);
    }
  }
  return null;
}

async function readBoundedHtml(response: Response): Promise<{ html: string; bytes: number }> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_PAGE_BYTES) {
    throw new LensWebsiteInspectionError('LENS_PAGE_TOO_LARGE', 'The public page exceeds the 256 KiB inspection limit.', 413);
  }
  if (!response.body) return { html: '', bytes: 0 };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_PAGE_BYTES) {
        await reader.cancel();
        throw new LensWebsiteInspectionError('LENS_PAGE_TOO_LARGE', 'The public page exceeds the 256 KiB inspection limit.', 413);
      }
      chunks.push(value);
    }
  } finally {
    try { reader.releaseLock(); } catch { /* stream already closed */ }
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { html: new TextDecoder().decode(bytes), bytes: total };
}

function parseInspection(html: string, requestedUrl: string, finalUrl: string, httpStatus: number, bytes: number, fetchedAt: string, xRobotsTag: string | null): LensWebsiteInspection {
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  const title = titleMatch ? plainText(titleMatch[1], 200) || null : null;
  const description = readMeta(html, 'description');
  const canonicalTag = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((match) => attributes(match[0]))
    .find((attrs) => (attrs.rel || '').toLowerCase().split(/\s+/).includes('canonical'));
  let canonicalUrl: string | null = null;
  if (canonicalTag?.href) {
    try {
      const candidate = new URL(canonicalTag.href, finalUrl);
      if (candidate.protocol === 'https:' && candidate.hostname === new URL(finalUrl).hostname && !candidate.username && !candidate.password) {
        candidate.hash = '';
        canonicalUrl = candidate.toString();
      }
    } catch { /* Ignore invalid canonical metadata. */ }
  }
  const headings: string[] = [];
  for (const match of html.matchAll(/<h([12])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)) {
    const value = plainText(match[2], 160);
    if (value && !headings.includes(value)) headings.push(value);
    if (headings.length >= 8) break;
  }
  const anchorHrefs = [...html.matchAll(/<a\b[^>]*>/gi)]
    .map((match) => (attributes(match[0]).href || '').trim().toLowerCase())
    .filter(Boolean);
  const hasWhatsapp = anchorHrefs.some((href) => href.includes('wa.me/') || href.includes('whatsapp.com/'));
  const hasContact = hasWhatsapp || anchorHrefs.some((href) => href.startsWith('mailto:') || href.startsWith('tel:'));
  const socialHosts: Array<[string, string]> = [
    ['instagram', 'instagram.com'],
    ['facebook', 'facebook.com'],
    ['tiktok', 'tiktok.com'],
    ['linkedin', 'linkedin.com'],
    ['youtube', 'youtube.com'],
  ];
  const socialPlatforms = socialHosts
    .filter(([, host]) => anchorHrefs.some((href) => href.includes(host)))
    .map(([name]) => name);
  const viewport = html.match(/<meta\b[^>]*>/gi)?.some((tag) => {
    const attrs = attributes(tag);
    return (attrs.name || '').toLowerCase() === 'viewport' && !!attrs.content?.trim();
  }) ?? false;
  const hasStructuredData = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["']/i.test(html) ||
    /\bitemscope\b[^>]*\bitemtype\s*=|\bitemtype\s*=\s*["'][^"']*schema\.org/i.test(html);
  const openGraph = {
    title: !!readMeta(html, 'og:title'),
    description: !!readMeta(html, 'og:description'),
    image: !!readMeta(html, 'og:image'),
  };
  const h1Count = [...html.matchAll(/<h1\b[^>]*>/gi)].length;
  const imageTags = [...html.matchAll(/<img\b[^>]*>/gi)].map((match) => attributes(match[0]));
  const imagesWithoutAlt = imageTags.filter((attrs) => attrs.alt === undefined).length;
  const noindex = /noindex/i.test(readMeta(html, 'robots') || '') || /noindex/i.test(xRobotsTag || '');
  const warnings: string[] = [];
  if (!title) warnings.push('No page title found.');
  if (!description) warnings.push('No meta description found.');
  if (!headings.some((heading) => !!heading)) warnings.push('No H1/H2 heading found.');
  if (!viewport) warnings.push('No mobile viewport declaration found.');
  if (!openGraph.title || !openGraph.description || !openGraph.image) warnings.push('One or more Open Graph sharing tags are missing.');
  if (imagesWithoutAlt > 0) warnings.push(imagesWithoutAlt + ' image(s) have no non-empty alt text.');
  if (!hasStructuredData) warnings.push('No JSON-LD or schema.org microdata was detected.');
  if (!hasContact) warnings.push('No email, telephone or WhatsApp link was found in the page markup.');
  if (noindex) warnings.push('The page indicates that search indexing is disabled.');
  const observations = warnings.slice();
  if (h1Count === 0) observations.push('No H1 heading was detected.');
  if (h1Count > 1) observations.push('Multiple H1 headings were detected; review the page outline.');
  return {
    fetched_at: fetchedAt,
    requested_url: requestedUrl,
    final_url: finalUrl,
    http_status: httpStatus,
    title,
    description,
    canonical_url: canonicalUrl,
    headings,
    has_mobile_viewport: viewport,
    has_structured_data: hasStructuredData,
    has_open_graph: openGraph,
    h1_count: h1Count,
    image_count: imageTags.length,
    images_without_alt: imagesWithoutAlt,
    has_contact_link: hasContact,
    has_whatsapp_link: hasWhatsapp,
    social_platforms: socialPlatforms,
    noindex,
    page_bytes: bytes,
    warnings,
    observations,
  };
}

/**
 * Fetch one owner-selected public HTML page. Redirects must stay on the exact approved
 * hostname, the response is size/time bounded, and the source is never crawled recursively.
 */
export async function inspectLensWebsite(
  rawUrl: string,
  approvedBaseUrl: string,
  fetcher: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): Promise<LensWebsiteInspection> {
  const initial = validateLensWebsiteTarget(rawUrl, approvedBaseUrl);
  if (!initial) {
    throw new LensWebsiteInspectionError('LENS_TARGET_NOT_APPROVED', 'The page must be HTTPS on the exact owner-approved public hostname and path.', 409);
  }
  let current = initial;
  let response: Response | null = null;
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    try {
      response = await fetcher(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        headers: {
          accept: 'text/html,application/xhtml+xml;q=0.9',
          'user-agent': 'BrandwalaDigitalStudio-LENS/1.0 (owner-triggered one-page review)',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new LensWebsiteInspectionError('LENS_FETCH_FAILED', 'The public page could not be reached within the inspection time limit.', 504);
    }
    if (!REDIRECT_STATUSES.has(response.status)) break;
    const location = response.headers.get('location');
    if (!location || redirects === MAX_REDIRECTS) {
      throw new LensWebsiteInspectionError('LENS_REDIRECT_LIMIT', 'The page redirected too many times or omitted its redirect target.', 502);
    }
    const next = validateLensWebsiteTarget(new URL(location, current).toString(), approvedBaseUrl);
    if (!next || next.origin !== initial.origin) {
      throw new LensWebsiteInspectionError('LENS_REDIRECT_BLOCKED', 'The page redirected outside the owner-approved HTTPS hostname.', 502);
    }
    current = next;
  }
  if (!response) throw new LensWebsiteInspectionError('LENS_FETCH_FAILED', 'The public page could not be reached.', 502);
  if (response.status !== 200) {
    throw new LensWebsiteInspectionError('LENS_HTTP_STATUS', 'The public page did not return HTTP 200.', 502);
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
    throw new LensWebsiteInspectionError('LENS_UNSUPPORTED_CONTENT_TYPE', 'Only HTML pages can be inspected.', 415);
  }
  const { html, bytes } = await readBoundedHtml(response);
  if (!html.trim()) throw new LensWebsiteInspectionError('LENS_EMPTY_PAGE', 'The public page returned an empty HTML document.', 502);
  return parseInspection(html, initial.toString(), current.toString(), response.status, bytes, now().toISOString(), response.headers.get('x-robots-tag'));
}
