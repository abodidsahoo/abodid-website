import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import * as cheerio from 'cheerio';
import { isAmazonHostedUrl, isDisallowedAmazonImageUrl } from '../affiliate/amazon';
import { measureXRImageQuality } from '../xr-showcase/image-quality.js';

const PAGE_LIMIT_BYTES = 4 * 1024 * 1024;
const IMAGE_LIMIT_BYTES = 10 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 6;
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const PRIVATE_IPV4_RANGES = [
  /^0\./,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^192\.168\./,
  /^224\./,
  /^24[0-9]\./,
  /^25[0-5]\./,
];

const isPrivateAddress = (address: string) => {
  if (address === '::1' || address === '::' || address.startsWith('fc') || address.startsWith('fd')) {
    return true;
  }
  if (address.startsWith('fe8') || address.startsWith('fe9') || address.startsWith('fea') || address.startsWith('feb')) {
    return true;
  }
  if (PRIVATE_IPV4_RANGES.some((pattern) => pattern.test(address))) return true;
  const parts = address.split('.').map(Number);
  return parts.length === 4 && parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
};

export const assertPublicHttpUrl = async (value: string): Promise<URL> => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Enter a complete website URL beginning with http:// or https://.');
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only public http:// and https:// links are supported.');
  }

  const hostname = url.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Private network links cannot be used.');
  }

  const addresses = isIP(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new Error('Private network links cannot be used.');
  }

  return url;
};

export const fetchPublicUrl = async (
  value: string,
  init: RequestInit = {},
): Promise<{ response: Response; url: URL }> => {
  let url = await assertPublicHttpUrl(value);

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    const response = await fetch(url, {
      ...init,
      redirect: 'manual',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (![301, 302, 303, 307, 308].includes(response.status)) {
      return { response, url };
    }

    const location = response.headers.get('location');
    if (!location) throw new Error('The website returned an invalid redirect.');
    url = await assertPublicHttpUrl(new URL(location, url).toString());
  }

  throw new Error('The website redirected too many times.');
};

const readLimitedText = async (response: Response): Promise<string> => {
  const declaredSize = Number(response.headers.get('content-length') || 0);
  if (declaredSize > PAGE_LIMIT_BYTES) throw new Error('The linked page is too large to inspect.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > PAGE_LIMIT_BYTES) throw new Error('The linked page is too large to inspect.');
  return new TextDecoder().decode(bytes);
};

const absolutize = (candidate: string | undefined | null, baseUrl: string): string | null => {
  if (!candidate) return null;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (!['http:', 'https:'].includes(resolved.protocol)) return null;
    if (resolved.protocol === 'http:' && new URL(baseUrl).protocol === 'https:') {
      resolved.protocol = 'https:';
    }
    return isDisallowedAmazonImageUrl(resolved.toString()) ? null : resolved.toString();
  } catch {
    return null;
  }
};

const pickBestFromSrcset = (srcset: string | undefined, baseUrl: string): string | null => {
  if (!srcset) return null;
  const entries = srcset
    .split(',')
    .map((part) => part.trim())
    .map((part) => {
      const [rawUrl, descriptor] = part.split(/\s+/);
      const num = descriptor ? parseFloat(descriptor) : 1;
      return { url: rawUrl, weight: Number.isFinite(num) ? num : 1 };
    })
    .filter((entry) => entry.url)
    .sort((a, b) => b.weight - a.weight);

  return entries.length ? absolutize(entries[0].url, baseUrl) : null;
};

const firstMeta = (selectors: string[], $: cheerio.CheerioAPI): string => {
  for (const selector of selectors) {
    const value = $(selector).attr('content') || $(selector).attr('href');
    if (value?.trim()) return value.trim();
  }
  return '';
};

const isUsefulImageCandidate = (value: string | null | undefined, { allowIcon = false } = {}): value is string => {
  if (!value || value.startsWith('data:') || isDisallowedAmazonImageUrl(value)) return false;
  const lower = value.toLowerCase();
  if (/\.svg(?:[?#]|$)/.test(lower)) return false;
  const blocked = [
    'sprite',
    'cookie',
    'badge',
    'tracking',
    'pixel',
    '1x1',
    'blank.gif',
    'spacer',
    'avatar',
    'doubleclick',
    'googlesyndication',
  ];
  if (!allowIcon) {
    blocked.push('favicon', '/icon-', 'logo-small', 'apple-touch-icon-precomposed');
  }
  return !blocked.some((token) => lower.includes(token));
};

const extractJsonLdImages = ($: cheerio.CheerioAPI, baseUrl: string): string[] => {
  const results: string[] = [];
  for (const script of $('script[type="application/ld+json"]').toArray()) {
    try {
      const parsed = JSON.parse($(script).contents().text());
      const roots = Array.isArray(parsed) ? parsed : [parsed];
      const nodes = roots.flatMap((root) => [root, ...(Array.isArray(root?.['@graph']) ? root['@graph'] : [])]);
      for (const node of nodes) {
        const image = node?.image || node?.thumbnailUrl;
        const candidates = Array.isArray(image) ? image : [image];
        for (const item of candidates) {
          const raw = typeof item === 'string' ? item : item?.url || item?.contentUrl;
          const resolved = absolutize(raw, baseUrl);
          if (isUsefulImageCandidate(resolved)) results.push(resolved);
        }
      }
    } catch {
      // Ignore malformed JSON-LD blocks.
    }
  }
  return results;
};

const extractYouTubeId = (value: string): string | null => {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') return url.pathname.split('/').filter(Boolean)[0] || null;
    if (['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      if (url.searchParams.get('v')) return url.searchParams.get('v');
      const parts = url.pathname.split('/').filter(Boolean);
      if (['embed', 'shorts', 'live'].includes(parts[0])) return parts[1] || null;
    }
  } catch {
    return null;
  }
  return null;
};

const extractVimeoId = (value: string): string | null => {
  try {
    const url = new URL(value);
    if (!url.hostname.includes('vimeo.com')) return null;
    const match = url.pathname.match(/\/(?:video\/)?([0-9]+)(?:$|\/)/);
    return match?.[1] || null;
  } catch {
    return null;
  }
};

type CandidateInfo = {
  url: string;
  source: string;
  priority: number;
};

const inspectImageCandidate = async (candidate: CandidateInfo) => {
  try {
    const { response } = await fetchPublicUrl(candidate.url, {
      headers: {
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'User-Agent': USER_AGENT,
      },
    });
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    const declaredSize = Number(response.headers.get('content-length') || 0);
    if (
      !response.ok ||
      !contentType.startsWith('image/') ||
      contentType.includes('svg') ||
      declaredSize > IMAGE_LIMIT_BYTES
    ) {
      return null;
    }

    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength < 1024 || bytes.byteLength > IMAGE_LIMIT_BYTES) return null;

    const quality = await measureXRImageQuality(bytes, candidate.url);
    if (!quality || quality.width < 180 || quality.height < 120) return null;

    // Slight preference for landscape / editorial hero aspect ratios and higher-priority meta tags.
    const ratio = quality.width / quality.height;
    const aspectBonus = ratio >= 1.15 && ratio <= 2.4 ? 1.12 : ratio >= 0.85 && ratio <= 2.8 ? 1.0 : 0.78;
    const priorityBonus = 1 + candidate.priority * 0.08;
    return {
      ...candidate,
      ...quality,
      adjustedScore: quality.score * aspectBonus * priorityBonus,
    };
  } catch {
    return null;
  }
};

export type ExtractedResourceMetadata = {
  title: string;
  description: string;
  image: string;
  finalUrl: string;
  strategy: string;
  candidates: Array<{ url: string; source: string; width: number; height: number }>;
};

export async function extractResourceMetadata(rawUrl: string): Promise<ExtractedResourceMetadata> {
  const requestedUrl = await assertPublicHttpUrl(rawUrl.trim());
  if (isAmazonHostedUrl(requestedUrl.toString())) {
    throw new Error('Amazon URLs cannot be scraped. Enter details and upload your own cover image.');
  }

  // 1. YouTube video shortcut
  const ytId = extractYouTubeId(requestedUrl.toString());
  if (ytId) {
    let title = '';
    let description = '';
    try {
      const oEmbedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(requestedUrl.toString())}&format=json`;
      const { response } = await fetchPublicUrl(oEmbedUrl, { headers: { 'User-Agent': USER_AGENT } });
      if (response.ok) {
        const data = (await response.json()) as { title?: string; author_name?: string };
        title = data.title?.trim() || '';
        description = data.author_name ? `Video by ${data.author_name} on YouTube.` : '';
      }
    } catch {
      // Fallback to standard thumbnail candidates.
    }

    const ytCandidates: CandidateInfo[] = [
      { url: `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`, source: 'youtube:maxres', priority: 5 },
      { url: `https://i.ytimg.com/vi/${ytId}/sddefault.jpg`, source: 'youtube:sd', priority: 4 },
      { url: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`, source: 'youtube:hq', priority: 3 },
    ];
    const scored = (await Promise.all(ytCandidates.map(inspectImageCandidate)))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .sort((a, b) => b.adjustedScore - a.adjustedScore);

    return {
      title,
      description,
      image: scored[0]?.url || ytCandidates[2].url,
      finalUrl: requestedUrl.toString(),
      strategy: scored[0]?.source || 'youtube:fallback',
      candidates: scored.map(({ url, source, width, height }) => ({ url, source, width, height })),
    };
  }

  // 2. Vimeo video shortcut
  const vimeoId = extractVimeoId(requestedUrl.toString());
  if (vimeoId) {
    try {
      const oEmbedUrl = `https://vimeo.com/api/oembed.json?url=${encodeURIComponent(requestedUrl.toString())}`;
      const { response } = await fetchPublicUrl(oEmbedUrl, { headers: { 'User-Agent': USER_AGENT } });
      if (response.ok) {
        const data = (await response.json()) as {
          title?: string;
          description?: string;
          thumbnail_url?: string;
        };
        const thumb = absolutize(data.thumbnail_url, requestedUrl.toString());
        if (thumb) {
          return {
            title: data.title?.trim() || '',
            description: data.description?.trim() || '',
            image: thumb,
            finalUrl: requestedUrl.toString(),
            strategy: 'vimeo:oembed',
            candidates: [{ url: thumb, source: 'vimeo:oembed', width: 0, height: 0 }],
          };
        }
      }
    } catch {
      // Fall through to HTML scraping.
    }
  }

  // 3. Standard multi-strategy HTML extraction
  const { response, url: finalUrl } = await fetchPublicUrl(requestedUrl.toString(), {
    headers: {
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-GB,en;q=0.9',
      'User-Agent': USER_AGENT,
    },
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch URL: ${response.status}`);
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
    throw new Error('The link does not point to a readable web page.');
  }

  const html = await readLimitedText(response);
  const $ = cheerio.load(html);
  const baseUrl = finalUrl.toString();

  const title =
    firstMeta(['meta[property="og:title"]', 'meta[name="twitter:title"]'], $) ||
    $('title').first().text().trim() ||
    '';

  const description = firstMeta(
    ['meta[property="og:description"]', 'meta[name="twitter:description"]', 'meta[name="description"]'],
    $,
  );

  const rawCandidates: CandidateInfo[] = [];
  const pushCandidate = (url: string | null | undefined, source: string, priority: number, opts = {}) => {
    if (isUsefulImageCandidate(url, opts)) {
      rawCandidates.push({ url, source, priority });
    }
  };

  // Priority 5: OpenGraph images
  for (const sel of [
    'meta[property="og:image:secure_url"]',
    'meta[property="og:image"]',
    'meta[name="og:image"]',
  ]) {
    $(sel).each((_, el) => {
      pushCandidate(absolutize($(el).attr('content'), baseUrl), 'og:image', 5);
    });
  }

  // Priority 4: Twitter / X card images
  for (const sel of [
    'meta[name="twitter:image"]',
    'meta[property="twitter:image"]',
    'meta[name="twitter:image:src"]',
  ]) {
    $(sel).each((_, el) => {
      pushCandidate(absolutize($(el).attr('content'), baseUrl), 'twitter:image', 4);
    });
  }

  // Priority 3: link rel=image_src, itemprop=image, JSON-LD
  pushCandidate(absolutize($('link[rel="image_src"]').attr('href'), baseUrl), 'link:image_src', 3);
  pushCandidate(absolutize($('meta[itemprop="image"]').attr('content'), baseUrl), 'itemprop:image', 3);
  for (const jsonLdUrl of extractJsonLdImages($, baseUrl)) {
    pushCandidate(jsonLdUrl, 'json-ld', 3);
  }

  // Priority 2: Meaningful inline images from main/article/figure/img
  const imgElements = $('main img, article img, figure img, [role="main"] img, img').toArray();
  let inlineAdded = 0;
  for (const el of imgElements) {
    if (inlineAdded >= 6) break;
    const node = $(el);
    const widthAttr = Number(node.attr('width') || 0);
    const heightAttr = Number(node.attr('height') || 0);
    if ((widthAttr > 0 && widthAttr < 160) || (heightAttr > 0 && heightAttr < 100)) continue;
    const candidate =
      pickBestFromSrcset(node.attr('srcset') || node.attr('data-srcset'), baseUrl) ||
      absolutize(node.attr('data-src') || node.attr('data-lazy-src') || node.attr('src'), baseUrl);
    if (isUsefulImageCandidate(candidate) && !rawCandidates.some((c) => c.url === candidate)) {
      pushCandidate(candidate, 'page:img', 2);
      inlineAdded += 1;
    }
  }

  // Priority 1: High-res apple-touch-icon (last resort only if nothing else works)
  for (const iconEl of $('link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]').toArray()) {
    pushCandidate(absolutize($(iconEl).attr('href'), baseUrl), 'apple-touch-icon', 1, { allowIcon: true });
  }

  // Deduplicate keeping highest priority per URL
  const dedupedMap = new Map<string, CandidateInfo>();
  for (const candidate of rawCandidates) {
    const existing = dedupedMap.get(candidate.url);
    if (!existing || candidate.priority > existing.priority) {
      dedupedMap.set(candidate.url, candidate);
    }
  }
  const uniqueCandidates = [...dedupedMap.values()]
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 8);

  const inspected = (await Promise.all(uniqueCandidates.map(inspectImageCandidate)))
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .sort((a, b) => b.adjustedScore - a.adjustedScore);

  const winner = inspected[0] || null;
  // If image quality inspection couldn't download due to hotlink/bot protection on the image host,
  // still return the highest-priority meta candidate (og:image / twitter:image) so the caller can decide.
  const fallbackMeta = !winner
    ? uniqueCandidates.find((c) => c.priority >= 3) || null
    : null;

  return {
    title: title.slice(0, 200),
    description: description.slice(0, 1200),
    image: winner?.url || fallbackMeta?.url || '',
    finalUrl: baseUrl,
    strategy: winner ? winner.source : fallbackMeta ? `${fallbackMeta.source}:unverified` : 'none',
    candidates: (inspected.length ? inspected : uniqueCandidates.slice(0, 5)).map((item) => ({
      url: item.url,
      source: item.source,
      width: 'width' in item ? item.width : 0,
      height: 'height' in item ? item.height : 0,
    })),
  };
}
