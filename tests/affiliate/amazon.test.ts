import { describe, expect, it } from 'vitest';
import {
  AMAZON_DISCLOSURE_TEXT,
  blocksContainAffiliateLinks,
  decorateAffiliateLink,
  hasAffiliateUrl,
  isAmazonHostedUrl,
  isDisallowedAmazonImageUrl,
  renderMarkdownWithAffiliate,
} from '../../src/lib/affiliate/amazon';

describe('Amazon Associates affiliate helper', () => {
  it('tags amazon.com with US Store ID and compliant attributes', () => {
    const result = decorateAffiliateLink('https://www.amazon.com/dp/B08X3J5Z6Y');
    expect(result.isAffiliate).toBe(true);
    expect(result.tag).toBe('abodidsahoo-20');
    expect(result.rel).toBe('nofollow sponsored noopener');
    expect(result.target).toBe('_blank');
    expect(result.href).toBe('https://www.amazon.com/dp/B08X3J5Z6Y?tag=abodidsahoo-20');
  });

  it('tags amazon.co.uk with UK Store ID and strips wishlist parameters', () => {
    const raw =
      'https://www.amazon.co.uk/dp/1566392705?coliid=I8FOWUT33JQU0&colid=2BIVSJWZ1ZZZV&th=1&linkCode=ll2&tag=wrong-21&gaOptInStatus=true';
    const result = decorateAffiliateLink(raw);
    expect(result.isAffiliate).toBe(true);
    expect(result.tag).toBe('abodidsahoo03-21');
    expect(result.rel).toBe('nofollow sponsored noopener');
    expect(result.target).toBe('_blank');
    const parsed = new URL(result.href);
    expect(parsed.searchParams.get('tag')).toBe('abodidsahoo03-21');
    expect(parsed.searchParams.get('th')).toBe('1');
    expect(parsed.searchParams.get('coliid')).toBeNull();
    expect(parsed.searchParams.get('colid')).toBeNull();
    expect(parsed.searchParams.get('gaOptInStatus')).toBeNull();
  });

  it('flags Amazon shorteners including link.amazon without cloaking', () => {
    expect(isAmazonHostedUrl('https://link.amazon/B0hI0XTww')).toBe(true);
    expect(hasAffiliateUrl(['https://link.amazon/B0hI0XTww'])).toBe(true);
    const res = decorateAffiliateLink('https://link.amazon/B0hI0XTww');
    expect(res.isShortener).toBe(true);
    expect(res.rel).toBe('nofollow sponsored noopener');
    expect(res.target).toBe('_blank');
  });

  it('does not rewrite relative or non-Amazon links', () => {
    const internal = decorateAffiliateLink('/obsidian-vault/notes');
    expect(internal.isAffiliate).toBe(false);
    expect(internal.href).toBe('/obsidian-vault/notes');
    expect(internal.target).toBeUndefined();

    const external = decorateAffiliateLink('https://example.com/article');
    expect(external.isAffiliate).toBe(false);
    expect(external.rel).toBe('noopener noreferrer');
    expect(external.target).toBe('_blank');
  });

  it('blocks Amazon image CDN hotlinking in markdown rendering', () => {
    expect(isDisallowedAmazonImageUrl('https://m.media-amazon.com/images/I/51abc.jpg')).toBe(true);
    expect(isDisallowedAmazonImageUrl('https://assets.abodid.com/photos/book.webp')).toBe(false);
    const md = renderMarkdownWithAffiliate(
      '![Book](https://m.media-amazon.com/images/I/51abc.jpg) Read [it](https://www.amazon.co.uk/dp/1566392705).',
    );
    expect(md.html.includes('media-amazon.com')).toBe(false);
    expect(md.hasAffiliateLinks).toBe(true);
    expect(md.affiliateCount).toBe(1);
    expect(md.html).toMatch(/tag=abodidsahoo03-21/);
    expect(md.html).toMatch(/rel="nofollow sponsored noopener"/);
  });

  it('detects affiliate links inside blog block arrays and keeps verbatim disclosure', () => {
    expect(AMAZON_DISCLOSURE_TEXT).toBe(
      'As an Amazon Associate I earn from qualifying purchases.',
    );
    expect(
      blocksContainAffiliateLinks([
        {
          blockType: 'body_text',
          content: {
            text: 'Check [Final Negotiations](https://www.amazon.co.uk/dp/1566392705).',
          },
        },
      ]),
    ).toBe(true);
    expect(
      blocksContainAffiliateLinks([
        { blockType: 'body_text', content: { text: 'No store links here.' } },
      ]),
    ).toBe(false);
  });
});
