import test from 'node:test';
import assert from 'node:assert/strict';
import {
    isLegacySupabaseMoodboardUrl,
    isNewsletterGifAsset,
    mapCloudflareNewsletterMedia,
    NEWSLETTER_EXHIBITION_FOLDER,
    pickNewsletterMedia,
    replaceFirstNewsletterImage,
    replaceNewsletterSampleImages,
} from '../../src/lib/newsletter/media.js';

test('recognizes mood-board GIFs from each available metadata source', () => {
    assert.equal(isNewsletterGifAsset({ image_url: 'https://media.example.com/loop.gif?width=900' }), true);
    assert.equal(isNewsletterGifAsset({ image_url: 'https://cdn.example.com/transformed/123', storage_path: 'moodboard/loop.gif' }), true);
    assert.equal(isNewsletterGifAsset({ image_url: 'https://cdn.example.com/transformed/456', tags: ['motion', 'GIF'] }), true);
    assert.equal(isNewsletterGifAsset({ image_url: 'https://media.example.com/still.jpg', tags: ['image'] }), false);
});

test('selects a GIF only from eligible mood-board assets', () => {
    const gif = { publicUrl: 'https://media.example.com/loop.gif', isGif: true };
    const still = { publicUrl: 'https://media.example.com/still.jpg', isGif: false, isLandscape: true };

    assert.equal(pickNewsletterMedia([still, gif], 'gif'), gif);
    assert.equal(pickNewsletterMedia([still, gif], 'image'), still);
});

test('maps Cloudflare exhibition images into newsletter preview media', () => {
    const media = mapCloudflareNewsletterMedia([
        {
            id: 'exhibition-one',
            objectKey: `${NEWSLETTER_EXHIBITION_FOLDER}/installation.jpg`,
            publicUrl: 'https://photos.example.com/originals/exhibition-photos/installation.jpg',
            name: 'Installation view',
            mimeType: 'image/jpeg',
            width: 1800,
            height: 1200,
            altText: 'A gallery installation',
        },
        {
            id: 'not-an-image',
            publicUrl: 'https://photos.example.com/originals/exhibition-photos/walkthrough.mp4',
            mimeType: 'video/mp4',
        },
    ]);

    assert.equal(NEWSLETTER_EXHIBITION_FOLDER, 'photos/originals/exhibition-photos');
    assert.deepEqual(media, [{
        id: 'exhibition-one',
        publicUrl: 'https://photos.example.com/originals/exhibition-photos/installation.jpg',
        name: 'Installation view',
        altText: 'A gallery installation',
        isGif: false,
        isLandscape: true,
    }]);
    assert.equal(pickNewsletterMedia(media, 'image'), media[0]);
});

test('replaces only the first template image with the shuffled exhibition image', () => {
    const blocks = [
        { id: 'heading', type: 'heading', text: 'Hello' },
        { id: 'first', type: 'image', imageUrl: 'https://media.example.com/moodboard/old.jpg', alt: 'Old image' },
        { id: 'second', type: 'image', imageUrl: 'https://media.example.com/moodboard/keep.jpg', alt: 'Keep image' },
    ];
    const replacement = {
        publicUrl: 'https://photos.example.com/originals/exhibition-photos/new.jpg',
        altText: 'New exhibition view',
    };

    const nextBlocks = replaceFirstNewsletterImage(blocks, replacement);

    assert.notEqual(nextBlocks, blocks);
    assert.equal(blocks[1].imageUrl, 'https://media.example.com/moodboard/old.jpg');
    assert.equal(nextBlocks[1].imageUrl, replacement.publicUrl);
    assert.equal(nextBlocks[1].alt, replacement.altText);
    assert.equal(nextBlocks[1].previewSource, 'cloudflareExhibitions');
    assert.equal(nextBlocks[2], blocks[2]);
});

test('prefers the 800px WebP variant and its dimensions when available', () => {
    const media = mapCloudflareNewsletterMedia([
        {
            id: 'exhibition-variant',
            objectKey: `${NEWSLETTER_EXHIBITION_FOLDER}/installation.jpg`,
            publicUrl: 'https://assets.abodid.com/photos/originals/exhibition-photos/installation.jpg',
            name: 'installation.jpg',
            mimeType: 'image/jpeg',
            width: null,
            height: null,
            variants: {
                800: {
                    url: 'https://assets.abodid.com/photos/variants/exhibition-photos/800/installation-abc.webp',
                    width: 800,
                    height: 533,
                    mimeType: 'image/webp',
                },
            },
        },
    ]);

    assert.deepEqual(media, [{
        id: 'exhibition-variant',
        publicUrl: 'https://assets.abodid.com/photos/variants/exhibition-photos/800/installation-abc.webp',
        name: 'installation.jpg',
        altText: 'installation.jpg',
        isGif: false,
        isLandscape: true,
    }]);
});

test('detects legacy Supabase moodboard-assets URLs', () => {
    assert.equal(
        isLegacySupabaseMoodboardUrl('https://jwipqbjxpmgyevfzpjjx.supabase.co/storage/v1/object/public/moodboard-assets/uploads/moodboard/test.webp'),
        true,
    );
    assert.equal(
        isLegacySupabaseMoodboardUrl('https://assets.abodid.com/photos/variants/exhibition-photos/800/test.webp'),
        false,
    );
});

test('randomizes hero and column sample images while preserving manual images and GIFs', () => {
    const pool = [
        { publicUrl: 'https://assets.abodid.com/photos/variants/exhibition-photos/800/one.webp', altText: 'One', isGif: false, isLandscape: true },
        { publicUrl: 'https://assets.abodid.com/photos/variants/exhibition-photos/800/two.webp', altText: 'Two', isGif: false, isLandscape: true },
        { publicUrl: 'https://assets.abodid.com/photos/variants/exhibition-photos/800/three.webp', altText: 'Three', isGif: false, isLandscape: true },
    ];
    const blocks = [
        {
            id: 'hero',
            type: 'image',
            imageUrl: '',
            previewImageUrl: 'https://jwipqbjxpmgyevfzpjjx.supabase.co/storage/v1/object/public/moodboard-assets/uploads/moodboard/old-hero.webp',
            previewSource: 'moodboard',
        },
        {
            id: 'manual',
            type: 'image',
            imageUrl: 'https://assets.abodid.com/photos/custom/keep.webp',
            alt: 'Keep me',
            previewSource: 'manual',
        },
        {
            id: 'gif',
            type: 'gif',
            imageUrl: '',
            previewImageUrl: '',
            previewSource: 'moodboardGif',
        },
        {
            id: 'cols',
            type: 'columns',
            columns: [
                {
                    id: 'c0',
                    items: [{
                        id: 'img0',
                        type: 'image',
                        imageUrl: '',
                        previewImageUrl: 'https://jwipqbjxpmgyevfzpjjx.supabase.co/storage/v1/object/public/moodboard-assets/uploads/moodboard/old-col-0.webp',
                        previewImageAlt: 'Screenshot',
                        previewSource: 'moodboard',
                    }],
                },
                {
                    id: 'c1',
                    items: [{
                        id: 'img1',
                        type: 'image',
                        imageUrl: 'https://assets.abodid.com/photos/variants/exhibition-photos/800/stale-sample.webp',
                        previewSource: 'cloudflareExhibitions',
                    }],
                },
            ],
        },
    ];

    const next = replaceNewsletterSampleImages(blocks, pool, pool[0]);
    const assigned = [
        next[0].imageUrl,
        next[3].columns[0].items[0].imageUrl,
        next[3].columns[1].items[0].imageUrl,
    ];

    assert.equal(next[0].imageUrl, pool[0].publicUrl);
    assert.equal(new Set(assigned).size, 3);
    assert.ok(assigned.every((url) => pool.some((entry) => entry.publicUrl === url)));
    assert.equal(next[0].previewImageUrl, '');
    assert.equal(next[3].columns[0].items[0].previewImageAlt, '');
    assert.equal(next[1].imageUrl, 'https://assets.abodid.com/photos/custom/keep.webp');
    assert.equal(next[2].imageUrl, '');
});
