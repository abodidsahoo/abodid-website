import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMoodboardSearchSnapshot, getMoodboardSearchSnapshotUrl, parseMoodboardSearchSnapshot } from '../../src/lib/moodboardSearchSnapshot.js';
import { matchesMoodboardQuery } from '../../src/lib/moodboardDiscovery.js';
import { fetchMoodboardSemanticSearch, getMoodboardSemanticSearchUrl } from '../../src/lib/moodboardSemanticSearch.js';

const builtItems = [
    { id: 'one', title: 'First', artistName: '', tags: ['old'], imageUrl: '/one.webp' },
    { id: 'two', title: 'Second', artistName: '', tags: ['kept'], imageUrl: '/two.webp' },
];
const snapshot = (items) => parseMoodboardSearchSnapshot({ schemaVersion: 1, revision: 2, generatedAt: '2026-10-28T12:00:00Z', items });

test('a later publication makes saved tags searchable without changing the image or its order', () => {
    const state = snapshot([
        { id: 'one', title: 'First', artistName: 'Mira', tags: ['old', 'negative space'] },
        { id: 'two', title: 'Second', artistName: '', tags: ['kept'] },
    ]);
    const result = applyMoodboardSearchSnapshot(builtItems, state);
    assert.equal(matchesMoodboardQuery(result[0], 'negative space'), true);
    assert.equal(matchesMoodboardQuery(result[0], 'mira'), true);
    assert.equal(result[0].imageUrl, '/one.webp');
    assert.equal(result[1], builtItems[1]);
    assert.deepEqual(builtItems[0].tags, ['old']);
});

test('invalid, duplicate or incompatible data is rejected rather than blanking the gallery', () => {
    assert.throws(() => parseMoodboardSearchSnapshot({ items: [] }));
    const item = { id: 'one', title: '', artistName: '', tags: [] };
    assert.throws(() => snapshot([item, item]));
    assert.throws(() => snapshot([{ ...item, tags: [null] }]));
    assert.equal(applyMoodboardSearchSnapshot(builtItems, null), builtItems);
});

test('publication removes withdrawn references while retaining build data newer than the file', () => {
    const newer = { ...builtItems[0], updatedAt: '2026-10-28T12:01:00Z' };
    assert.deepEqual(applyMoodboardSearchSnapshot(builtItems, snapshot([])), []);
    assert.deepEqual(applyMoodboardSearchSnapshot([newer], snapshot([])), [newer]);
    assert.deepEqual(applyMoodboardSearchSnapshot([{ ...builtItems[0], createdAt: newer.updatedAt }], snapshot([])), [{ ...builtItems[0], createdAt: newer.updatedAt }]);
});

test('the public file URL is stable and needs no API key or cache-busting timestamp', () => {
    assert.equal(getMoodboardSearchSnapshotUrl('https://example.supabase.co/'), 'https://example.supabase.co/storage/v1/object/public/moodboard-search/search-v1.json');
    assert.equal(getMoodboardSearchSnapshotUrl(''), '');
});

test('a complete public record adds a newly uploaded image without a rebuild', () => {
    const added = {
        id: 'new', title: 'New image', artistName: 'Mira', tags: ['longing'],
        imageUrl: 'https://example.com/new.webp', thumbnailUrl: 'https://example.com/thumb.webp',
        originalUrl: 'https://example.com/original.jpg', sourceUrl: 'https://example.com/source',
        createdAt: '2026-10-28T11:00:00Z', imageWidth: 800, imageHeight: 1000,
    };
    const state = snapshot([...builtItems.map(({ id, title, artistName, tags }) => ({ id, title, artistName, tags })), added]);
    const photos = applyMoodboardSearchSnapshot(builtItems, state);
    assert.equal(photos.length, 3);
    assert.equal(photos[0].id, 'new');
    assert.equal(matchesMoodboardQuery(photos[0], 'longing'), true);
    assert.equal(photos[0].thumbnailUrl, added.thumbnailUrl);
});

test('unsafe media URLs are rejected and private fields cannot enter the gallery', () => {
    const base = { id: 'new', title: '', artistName: '', tags: [] };
    assert.throws(() => snapshot([{ ...base, imageUrl: 'javascript:alert(1)' }]));
    assert.throws(() => snapshot([{ ...base, sourceUrl: 'javascript:alert(1)' }]));
    const state = snapshot([{ ...base, master_tagging: { secret: true }, service_role: 'secret' }]);
    assert.equal(state.byId.get('new').master_tagging, undefined);
    assert.equal(state.byId.get('new').service_role, undefined);
});

test('semantic requests use the configured small endpoint and only the public client key', async (t) => {
    const endpoint = getMoodboardSemanticSearchUrl('https://example.supabase.co/');
    assert.equal(endpoint, 'https://example.supabase.co/functions/v1/moodboard-search?forceFunctionRegion=ap-south-1');
    t.mock.method(globalThis, 'fetch', async (url, options) => {
        assert.equal(url, endpoint);
        assert.equal(options.headers.apikey, 'public-test-key');
        assert.equal(options.credentials, 'omit');
        assert.deepEqual(JSON.parse(options.body), { query: 'quiet longing' });
        return Response.json({ items: [], generatedAt: '2026-12-06T08:00:00Z' });
    });
    const result = await fetchMoodboardSemanticSearch('quiet longing', undefined, endpoint, 'public-test-key');
    assert.deepEqual(result.items, []);
});

test('HTML error pages produce a plain recovery message', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => new Response('<html>Upstream unavailable</html>', { status: 503 }));
    await assert.rejects(fetchMoodboardSemanticSearch('quiet longing'), /Search is unavailable\. Please try again\./);
});
