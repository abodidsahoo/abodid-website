import * as cheerio from 'cheerio';
import { measureXRImageQuality } from '../src/lib/xr-showcase/image-quality.js';

const SUPABASE_URL = process.env.PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APPLY = process.argv.includes('--apply');
const BUCKET = 'hub_thumbnails';
const FOLDER = 'resource-thumbnails';
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('Missing PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  process.exit(1);
}

const absolutize = (candidate, baseUrl) => {
  if (!candidate) return null;
  const trimmed = String(candidate).trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (!['http:', 'https:'].includes(resolved.protocol)) return null;
    if (resolved.protocol === 'http:' && new URL(baseUrl).protocol === 'https:') {
      resolved.protocol = 'https:';
    }
    return resolved.toString();
  } catch {
    return null;
  }
};

const pickBestFromSrcset = (srcset, baseUrl) => {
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

const isUsefulCandidate = (value, { allowIcon = false } = {}) => {
  if (!value || value.startsWith('data:')) return false;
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
    blocked.push('favicon', '/icon-', 'logo-small');
  }
  return !blocked.some((token) => lower.includes(token));
};

const extractJsonLdImages = ($, baseUrl) => {
  const results = [];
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
          if (isUsefulCandidate(resolved)) results.push(resolved);
        }
      }
    } catch {
      // Ignore invalid JSON-LD
    }
  }
  return results;
};

const checkImage = async (url, source, priority) => {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'User-Agent': UA,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!res.ok || !ct.startsWith('image/') || ct.includes('svg')) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength < 800 || bytes.byteLength > 10 * 1024 * 1024) return null;
    const quality = await measureXRImageQuality(bytes, url);
    if (!quality || quality.width < 120 || quality.height < 90) return null;
    const ratio = quality.width / quality.height;
    const aspectBonus = ratio >= 1.15 && ratio <= 2.4 ? 1.12 : ratio >= 0.85 && ratio <= 2.8 ? 1.0 : 0.78;
    const priorityBonus = 1 + priority * 0.08;
    return { url, source, priority, ct, bytes, ...quality, adjustedScore: quality.score * aspectBonus * priorityBonus };
  } catch {
    return null;
  }
};

const checkExistingHealth = async (url) => {
  if (!url || !url.trim()) return { ok: false, reason: 'missing' };
  const result = await checkImage(url, 'existing', 5);
  return result ? { ok: true, width: result.width, height: result.height } : { ok: false, reason: 'broken' };
};

const extractBestImageForUrl = async (pageUrl) => {
  // Handle Google homepage with crisp brand image URL? Wait — first inspect HTML properly!
  try {
    const res = await fetch(pageUrl, {
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-GB,en;q=0.9',
        'User-Agent': UA,
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(12000),
    });
    const finalUrl = res.url || pageUrl;
    if (!res.ok) {
      return { best: null, reason: `page http ${res.status}`, finalUrl };
    }
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('text/html') && !ct.includes('xhtml')) {
      return { best: null, reason: `not html: ${ct}`, finalUrl };
    }
    const html = await res.text();
    const $ = cheerio.load(html);

    const raw = [];
    const push = (url, source, priority, opts = {}) => {
      if (isUsefulCandidate(url, opts)) raw.push({ url, source, priority });
    };

    for (const sel of ['meta[property="og:image:secure_url"]', 'meta[property="og:image"]', 'meta[name="og:image"]']) {
      $(sel).each((_, el) => push(absolutize($(el).attr('content'), finalUrl), 'og:image', 5));
    }
    for (const sel of ['meta[name="twitter:image"]', 'meta[property="twitter:image"]', 'meta[name="twitter:image:src"]']) {
      $(sel).each((_, el) => push(absolutize($(el).attr('content'), finalUrl), 'twitter:image', 4));
    }
    push(absolutize($('link[rel="image_src"]').attr('href'), finalUrl), 'link:image_src', 3);
    push(absolutize($('meta[itemprop="image"]').attr('content'), finalUrl), 'itemprop:image', 3);
    for (const jl of extractJsonLdImages($, finalUrl)) push(jl, 'json-ld', 3);

    // Inline page images
    let inline = 0;
    for (const el of $('main img, article img, figure img, [role="main"] img, img').toArray()) {
      if (inline >= 8) break;
      const node = $(el);
      const w = Number(node.attr('width') || 0);
      const h = Number(node.attr('height') || 0);
      if ((w > 0 && w < 140) || (h > 0 && h < 90)) continue;
      const c =
        pickBestFromSrcset(node.attr('srcset') || node.attr('data-srcset'), finalUrl) ||
        absolutize(node.attr('data-src') || node.attr('data-lazy-src') || node.attr('src'), finalUrl);
      if (isUsefulCandidate(c) && !raw.some((r) => r.url === c)) {
        push(c, 'page:img', 2);
        inline += 1;
      }
    }

    for (const iconEl of $('link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"], link[rel="icon"]').toArray()) {
      push(absolutize($(iconEl).attr('href'), finalUrl), 'icon', 1, { allowIcon: true });
    }

    const dedup = new Map();
    for (const item of raw) {
      const ex = dedup.get(item.url);
      if (!ex || item.priority > ex.priority) dedup.set(item.url, item);
    }
    const candidates = [...dedup.values()].sort((a, b) => b.priority - a.priority).slice(0, 10);
    const results = (await Promise.all(candidates.map((c) => checkImage(c.url, c.source, c.priority))))
      .filter(Boolean)
      .sort((a, b) => b.adjustedScore - a.adjustedScore);

    return {
      best: results[0] || null,
      candidatesCount: candidates.length,
      finalUrl,
      reason: results[0] ? 'ok' : `no valid image (${candidates.length} candidates tried)`,
    };
  } catch (err) {
    return { best: null, reason: err.name || err.message, finalUrl: pageUrl };
  }
};

const uploadToStorage = async (resourceId, image) => {
  const ext = image.ct.includes('png') ? 'png' : image.ct.includes('webp') ? 'webp' : image.ct.includes('gif') ? 'gif' : 'jpg';
  const filePath = `${FOLDER}/${resourceId}/extracted-${Date.now()}.${ext}`;
  const uploadRes = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${filePath}`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': image.ct,
      'x-upsert': 'true',
      'Cache-Control': '31536000',
    },
    body: image.bytes,
  });
  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Storage upload failed (${uploadRes.status}): ${errText}`);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${filePath}`;
};

const updateDbThumbnail = async (resourceId, thumbnailUrl) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/hub_resources?id=eq.${encodeURIComponent(resourceId)}`, {
    method: 'PATCH',
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({ thumbnail_url: thumbnailUrl, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) {
    throw new Error(`DB patch failed (${res.status}): ${await res.text()}`);
  }
};

const listRes = await fetch(
  `${SUPABASE_URL}/rest/v1/hub_resources?select=id,title,url,thumbnail_url,status&status=neq.deleted&order=created_at.desc`,
  { headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` } },
);
const rows = await listRes.json();
const urlCache = new Map();

console.log(`Scanning ${rows.length} active hub_resources (mode: ${APPLY ? 'APPLY' : 'DRY RUN'})...`);

let updated = 0;
let stillMissing = 0;

for (const row of rows) {
  const health = await checkExistingHealth(row.thumbnail_url);
  if (health.ok) continue;

  console.log(`\n→ [${row.status}] ${row.id.slice(0, 8)} | ${row.title} (${health.reason}) | ${row.url}`);
  if (row.thumbnail_url) console.log(`  old thumb: ${row.thumbnail_url}`);

  let extraction = urlCache.get(row.url);
  if (!extraction) {
    extraction = await extractBestImageForUrl(row.url);
    urlCache.set(row.url, extraction);
  }

  if (!extraction.best) {
    stillMissing += 1;
    console.log(`  ✕ Could not extract: ${extraction.reason} (final: ${extraction.finalUrl})`);
    continue;
  }

  console.log(
    `  ✓ Found [${extraction.best.source}] ${extraction.best.width}×${extraction.best.height} score=${extraction.best.score} → ${extraction.best.url}`,
  );

  if (APPLY) {
    try {
      // Upload to hub_thumbnails so images never break from hotlink protection or 403/429s!
      const storedUrl = await uploadToStorage(row.id, extraction.best);
      await updateDbThumbnail(row.id, storedUrl);
      console.log(`  ↑ Saved to Supabase Storage & DB: ${storedUrl}`);
      updated += 1;
    } catch (err) {
      // Fall back to direct verified URL if storage upload fails.
      try {
        await updateDbThumbnail(row.id, extraction.best.url);
        console.log(`  ↑ Storage failed (${err.message}); saved direct URL to DB.`);
        updated += 1;
      } catch (dbErr) {
        console.log(`  ✕ Failed saving to DB: ${dbErr.message}`);
        stillMissing += 1;
      }
    }
  } else {
    updated += 1;
  }
}

console.log(`\nSummary (${APPLY ? 'APPLY' : 'DRY RUN'}): extracted/updated=${updated}, stillMissing=${stillMissing}`);
