import { Marked, type Tokens } from 'marked';

export const AMAZON_DISCLOSURE_TEXT =
  'As an Amazon Associate I earn from qualifying purchases.';

/**
 * Canonical Amazon storefront hostnames (without leading www.) mapped to
 * Amazon Associates Store / Tracking IDs.
 *
 * Add `amazon.in` once you confirm your India Associates Store ID in
 * affiliate-program.amazon.in (do not reuse the UK tag for India).
 */
export const AMAZON_ASSOCIATE_TAGS: Record<string, string> = {
  'amazon.com': 'abodidsahoo-20',
  'amazon.co.uk': 'abodidsahoo03-21',
};

const AMAZON_BLOCKED_IMAGE_HOSTS = [
  'images-amazon.com',
  'media-amazon.com',
  'ssl-images-amazon.com',
];

const AMAZON_SHORTENER_HOSTS = new Set([
  'link.amazon',
  'amzn.to',
  'amzn.eu',
  'amzn.in',
  'a.co',
]);

/**
 * Personal / session parameters SiteStripe or wishlist URLs may attach.
 * Strip them so published links stay clean and do not leak wishlist IDs.
 */
const STRIPPED_AMAZON_PARAMS = ['coliid', 'colid', 'gaOptInStatus', 'qid', 'sr'];

export interface DecoratedLink {
  href: string;
  isAffiliate: boolean;
  isExternal: boolean;
  isShortener: boolean;
  marketplace: string | null;
  tag: string | null;
  rel: string | undefined;
  target: '_blank' | undefined;
}

function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^(www|smile|m)\./, '');
}

export function isAmazonMarketplaceUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return normalizeHost(parsed.hostname) in AMAZON_ASSOCIATE_TAGS;
  } catch {
    return false;
  }
}

export function isAmazonShortenerUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return AMAZON_SHORTENER_HOSTS.has(parsed.hostname.toLowerCase().replace(/^www\./, ''));
  } catch {
    return false;
  }
}

export function isAmazonHostedUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    const normalized = normalizeHost(parsed.hostname);
    return (
      normalized in AMAZON_ASSOCIATE_TAGS ||
      AMAZON_SHORTENER_HOSTS.has(normalized) ||
      /(^|\.)amazon\.[a-z.]+$/.test(normalized)
    );
  } catch {
    return false;
  }
}

export function isDisallowedAmazonImageUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return AMAZON_BLOCKED_IMAGE_HOSTS.some(
      (blocked) => host === blocked || host.endsWith(`.${blocked}`),
    );
  } catch {
    return false;
  }
}

export function decorateAffiliateLink(rawUrl?: string | null): DecoratedLink {
  const input = String(rawUrl || '').trim();
  if (!input) {
    return {
      href: '',
      isAffiliate: false,
      isExternal: false,
      isShortener: false,
      marketplace: null,
      tag: null,
      rel: undefined,
      target: undefined,
    };
  }

  // Keep relative, hash, mailto, and tel links untouched.
  if (!/^https?:\/\//i.test(input)) {
    return {
      href: input,
      isAffiliate: false,
      isExternal: false,
      isShortener: false,
      marketplace: null,
      tag: null,
      rel: undefined,
      target: undefined,
    };
  }

  try {
    const parsed = new URL(input);
    const host = normalizeHost(parsed.hostname);
    const tag = AMAZON_ASSOCIATE_TAGS[host];

    if (tag) {
      for (const param of STRIPPED_AMAZON_PARAMS) {
        parsed.searchParams.delete(param);
      }
      parsed.searchParams.set('tag', tag);
      return {
        href: parsed.toString(),
        isAffiliate: true,
        isExternal: true,
        isShortener: false,
        marketplace: host,
        tag,
        rel: 'nofollow sponsored noopener',
        target: '_blank',
      };
    }

    const isShortener = AMAZON_SHORTENER_HOSTS.has(host);
    return {
      href: parsed.toString(),
      isAffiliate: false,
      isExternal: true,
      isShortener,
      marketplace: null,
      tag: null,
      rel: isShortener ? 'nofollow sponsored noopener' : 'noopener noreferrer',
      target: '_blank',
    };
  } catch {
    return {
      href: input,
      isAffiliate: false,
      isExternal: true,
      isShortener: false,
      marketplace: null,
      tag: null,
      rel: 'noopener noreferrer',
      target: '_blank',
    };
  }
}

export function hasAffiliateUrl(urls: Array<string | null | undefined>): boolean {
  return urls.some((url) => isAmazonMarketplaceUrl(url) || isAmazonShortenerUrl(url));
}

function escapeAttr(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface AffiliateMarkdownResult {
  html: string;
  hasAffiliateLinks: boolean;
  affiliateCount: number;
}

/**
 * Parse Markdown using a fresh Marked instance (safe for concurrent SSR)
 * that tags Amazon links, strips wishlist params, blocks Amazon image
 * hotlinking, and reports whether disclosure must be rendered.
 */
export function renderMarkdownWithAffiliate(
  markdown: string,
  options: {
    transformImage?: (token: Tokens.Image) => string;
  } = {},
): AffiliateMarkdownResult {
  let affiliateCount = 0;

  const instance = new Marked();
  instance.use({
    renderer: {
      link(token) {
        const { href, title, tokens } = token;
        const label = this.parser.parseInline(tokens);
        const link = decorateAffiliateLink(href);
        if (link.isAffiliate || link.isShortener) {
          affiliateCount += 1;
        }
        const titleAttr = title ? ` title="${escapeAttr(title)}"` : '';
        const relAttr = link.rel ? ` rel="${link.rel}"` : '';
        const targetAttr = link.target ? ` target="${link.target}"` : '';
        const dataAttr = link.isAffiliate ? ' data-affiliate="amazon"' : '';
        return `<a href="${escapeAttr(link.href)}"${titleAttr}${targetAttr}${relAttr}${dataAttr}>${label}</a>`;
      },
      image(token) {
        if (isDisallowedAmazonImageUrl(token.href)) {
          return '';
        }
        if (options.transformImage) {
          return options.transformImage(token);
        }
        const alt = escapeAttr(token.text || '');
        const titleAttr = token.title ? ` title="${escapeAttr(token.title)}"` : '';
        return `<img src="${escapeAttr(token.href || '')}" alt="${alt}"${titleAttr} loading="lazy" />`;
      },
    },
  });

  const html = instance.parse(markdown || '', { async: false }) as string;
  return {
    html,
    hasAffiliateLinks: affiliateCount > 0,
    affiliateCount,
  };
}

/**
 * Detect whether a blog/research block array contains any Amazon links
 * or dedicated product_card blocks.
 */
export function blocksContainAffiliateLinks(blocks: unknown): boolean {
  if (!Array.isArray(blocks)) return false;
  const serialized = JSON.stringify(blocks);
  return (
    /(?:amazon\.(?:com|co\.uk)|link\.amazon|amzn\.(?:to|eu|in)|a\.co)/i.test(serialized) ||
    blocks.some((block: any) => (block?.blockType || block?.type) === 'product_card')
  );
}
