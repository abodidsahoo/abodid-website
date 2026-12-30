import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { load } from 'cheerio';
import BlogArticle from '../../src/components/blog/BlogArticle.jsx';
import BlogBlockRenderer from '../../src/components/blog/BlogBlockRenderer.jsx';

describe('Blog studio article and block renderer', () => {
  it('renders spacer height, highlight title, two-column gap, buttons, and image credits', () => {
    const blocks = [
      { id: 'sp', blockType: 'spacer', content: { height: 96 } },
      { id: 'sp0', blockType: 'spacer', content: { height: 0 } },
      { id: 'hl', blockType: 'highlight', content: { title: 'Note', text: 'Stay curious.' } },
      {
        id: 'cols',
        blockType: 'two_columns',
        settings: { columnGap: 48 },
        content: {
          columns: [
            { id: 'c1', items: [{ id: 't1', type: 'text', text: 'Column one' }] },
            { id: 'c2', items: [{ id: 'b1', type: 'button', label: 'Visit', url: 'https://example.com' }] },
          ],
        },
      },
      {
        id: 'gal',
        blockType: 'image_grid',
        settings: { columns: 2, displayMode: 'lightbox', mediaFit: 'contain' },
        content: {
          media: [
            { id: 'm1', url: '/one.jpg', alt: 'First', imageTitle: 'Frame 1', imageMedium: 'Film photograph', captureYear: '2024', credit: 'Abodid' },
          ],
        },
      },
      {
        id: 'test',
        blockType: 'testimonial',
        content: { heading: 'Praise', quote: 'Thoughtful work.', name: 'Ada', role: 'Curator', link: 'https://example.com/ada' },
      },
    ];

    const $ = load(renderToStaticMarkup(<BlogBlockRenderer blocks={blocks} />));
    expect($('.blog-block-spacer')).toHaveLength(1);
    expect($('.blog-block-spacer').attr('style')).toContain('96px');
    expect($('.block-highlight__title').text()).toBe('Note');
    expect($('.blog-block-columns').attr('style')).toContain('48px');
    expect($('a.blog-block-button').text()).toBe('Visit');
    expect($('.blog-block-gallery figcaption').text()).toBe('Frame 1 • Film photograph, 2024 • Credit: Abodid');
    expect($('.blog-block-gallery img').attr('style')).toContain('contain');
    expect($('.blog-block-meta__heading').text()).toBe('Praise');
    expect($('cite a').attr('href')).toBe('https://example.com/ada');
  });

  it('does not fall back to legacy markdown when authored blocks exist but are all hidden', () => {
    const post = {
      title: 'Hidden draft check',
      excerpt: 'Summary',
      content: 'Stale legacy markdown that must not appear',
      blocks: [{ id: 'h1', blockType: 'body_text', visible: false, content: { text: 'Private' } }],
    };
    const $ = load(renderToStaticMarkup(<BlogArticle post={post} preview />));
    expect($('#blog-post-real-content').text()).not.toContain('Stale legacy markdown');
    expect($('#blog-post-real-content').text()).not.toContain('Private');
  });

  it('shows affiliate disclosure for Amazon links inside shared blocks', () => {
    const post = {
      title: 'Gear notes',
      blocks: [
        { id: 'l1', blockType: 'external_link', content: { label: 'Camera', url: 'https://www.amazon.co.uk/dp/B000000000' } },
      ],
    };
    const $ = load(renderToStaticMarkup(<BlogArticle post={post} preview />));
    expect($('[data-affiliate-disclosure]')).toHaveLength(1);
  });
});
