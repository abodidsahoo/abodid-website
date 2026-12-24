import assert from 'node:assert/strict';
import test from 'node:test';
import {
    auditNewsletterPreflight,
    extractNewsletterImageUrls,
    generateNewsletterPlainText,
    GMAIL_CLIP_LIMIT_BYTES,
    measureEmailHtmlSize,
} from '../../src/lib/newsletter/preflight.js';
import { createNewsletterBlock, createNewsletterColumnItem } from '../../src/lib/newsletter/blocks.js';

test('measures email HTML size against Gmail 102 KB clipping threshold', () => {
    assert.equal(measureEmailHtmlSize('<p>Small</p>').status, 'ok');
    assert.equal(measureEmailHtmlSize('a'.repeat(85 * 1024)).status, 'warning');
    assert.equal(measureEmailHtmlSize('a'.repeat(GMAIL_CLIP_LIMIT_BYTES + 10)).status, 'clipped');
});

test('flags empty button URLs, placeholder subject, legacy image URLs, and raw filename alt text', () => {
    const blocks = [
        createNewsletterBlock('button', { label: 'Read more', url: '' }),
        createNewsletterBlock('image', {
            imageUrl: 'https://jwipqbjxpmgyevfzpjjx.supabase.co/storage/v1/object/public/moodboard-assets/uploads/moodboard/old.webp',
            alt: 'rca-2023-ting-photoshoot-collab-18.jpg',
        }),
        createNewsletterBlock('columns', {
            columns: [{
                id: 'c1',
                items: [createNewsletterColumnItem('button', { label: 'Explore', url: '' })],
            }],
        }),
    ];

    const { issues } = auditNewsletterPreflight({
        blocks,
        subject: 'Untitled newsletter',
        previewText: '',
        compiledHtml: '<p>Hello</p>',
    });

    const ids = issues.map((issue) => issue.id);
    assert.ok(ids.includes('placeholder-subject'));
    assert.ok(ids.includes('missing-preview-text'));
    assert.ok(issues.some((issue) => issue.title.includes('“Read more” button has no link')));
    assert.ok(issues.some((issue) => issue.title.includes('Column 1: “Explore” button has no link')));
    assert.ok(issues.some((issue) => issue.title.includes('Broken legacy image link')));
    assert.ok(issues.some((issue) => issue.title.includes('Filename left in alt text')));
});

test('extracts unique image URLs across top-level and column blocks', () => {
    const urls = extractNewsletterImageUrls([
        createNewsletterBlock('image', { imageUrl: 'https://assets.abodid.com/one.webp' }),
        createNewsletterBlock('columns', {
            columns: [{
                id: 'c1',
                items: [
                    createNewsletterColumnItem('image', { imageUrl: 'https://assets.abodid.com/one.webp' }),
                    createNewsletterColumnItem('image', { imageUrl: 'https://assets.abodid.com/two.webp' }),
                ],
            }],
        }),
    ]);

    assert.deepEqual(urls, [
        'https://assets.abodid.com/one.webp',
        'https://assets.abodid.com/two.webp',
    ]);
});

test('generates readable plain-text fallback with inline links and unsubscribe token', () => {
    const text = generateNewsletterPlainText({
        subject: 'Weekly note',
        previewText: 'Short summary',
        blocks: [
            createNewsletterBlock('headingGroup', { headingText: 'Hello there', subheadingText: 'Sub line' }),
            createNewsletterBlock('text', {
                text: 'Visit my studio page.',
                links: [{ start: 9, end: 20, url: 'https://abodid.com/services' }],
            }),
            createNewsletterBlock('button', { label: 'Read more', url: 'https://abodid.com/blog' }),
            createNewsletterBlock('button', { label: 'Hidden CTA', url: '' }),
        ],
    });

    assert.match(text, /Weekly note/);
    assert.match(text, /Hello there\nSub line/);
    assert.match(text, /Visit my studio page \(https:\/\/abodid\.com\/services\)\./);
    assert.match(text, /Read more: https:\/\/abodid\.com\/blog/);
    assert.doesNotMatch(text, /Hidden CTA/);
    assert.match(text, /Unsubscribe: \{\{unsubscribe_url\}\}/);
});
