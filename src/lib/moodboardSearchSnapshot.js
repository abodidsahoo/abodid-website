import { isMoodboardPaletteData } from './moodboard/paletteCore.ts';

export const MOODBOARD_SEARCH_BUCKET = 'moodboard-search';
export const MOODBOARD_SEARCH_FILE = 'search-v1.json';

export function getMoodboardSearchSnapshotUrl(supabaseUrl) {
    if (!supabaseUrl) return '';
    return `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/${MOODBOARD_SEARCH_BUCKET}/${MOODBOARD_SEARCH_FILE}`;
}

const safeUrl = (value) => typeof value === 'string' && (
    /^https?:\/\//i.test(value) || (value.startsWith('/') && !value.startsWith('//'))
);

// Whitelist the public payload, rather than spreading arbitrary server fields.
// Media fields are optional for older v1 publications, but required for arrivals.
export function parseMoodboardSearchItem(item) {
    if (!item || typeof item.id !== 'string' || !item.id
        || typeof item.title !== 'string' || typeof item.artistName !== 'string'
        || !Array.isArray(item.tags) || item.tags.some((tag) => typeof tag !== 'string')) {
        throw new Error('Invalid moodboard search entry.');
    }
    const result = { id: item.id, title: item.title, artistName: item.artistName, tags: item.tags };
    for (const key of ['imageUrl', 'thumbnailUrl', 'originalUrl', 'sourceUrl']) {
        if (item[key] === '') result[key] = '';
        else if (item[key] !== undefined) {
            if (!safeUrl(item[key])) throw new Error('Invalid moodboard image URL.');
            result[key] = item[key];
        }
    }
    for (const key of ['imageWidth', 'imageHeight', 'aspectRatio']) {
        if (item[key] === null || (Number.isFinite(item[key]) && item[key] > 0)) result[key] = item[key];
    }
    for (const key of ['createdAt', 'updatedAt']) {
        if (typeof item[key] === 'string' && Number.isFinite(Date.parse(item[key]))) result[key] = item[key];
    }
    if (item.palette === null || isMoodboardPaletteData(item.palette)) result.palette = item.palette;
    return result;
}

export function parseMoodboardSearchSnapshot(value) {
    if (value?.schemaVersion !== 1 || !Number.isSafeInteger(value.revision) || value.revision < 1
        || typeof value.generatedAt !== 'string' || !Number.isFinite(Date.parse(value.generatedAt))
        || !Array.isArray(value.items) || value.items.length > 50_000) {
        throw new Error('Invalid moodboard search snapshot.');
    }
    const byId = new Map();
    for (const item of value.items) {
        const parsed = parseMoodboardSearchItem(item);
        if (byId.has(parsed.id)) throw new Error('Duplicate moodboard search entry.');
        byId.set(parsed.id, parsed);
    }
    return { byId, revision: value.revision, generatedAt: Date.parse(value.generatedAt) };
}

export function applyMoodboardSearchSnapshot(items, snapshot) {
    if (!snapshot) return items;
    const existingIds = new Set(items.map((item) => item?.id));
    const arrivals = [...snapshot.byId.values()].filter((item) => !existingIds.has(item.id) && item.imageUrl && item.thumbnailUrl)
        .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
    const updated = items.flatMap((item) => {
        if (!item || typeof item !== 'object') return [];
        // A newly deployed page can be newer than the most recent publication.
        if (Date.parse(item.updatedAt) > snapshot.generatedAt) return [item];
        const entry = snapshot.byId.get(item.id);
        // The file contains every published ID. Drop withdrawn references.
        if (!entry) return Date.parse(item.createdAt) > snapshot.generatedAt ? [item] : [];
        if (Object.keys(entry).filter((key) => key !== 'tags').every((key) => item[key] === entry[key])
            && item.tags?.length === entry.tags.length
            && item.tags.every((tag, index) => tag === entry.tags[index])) return [item];
        return [{ ...item, ...entry }];
    });
    return [...arrivals, ...updated];
}

export async function fetchMoodboardSearchSnapshot(url, signal) {
    const response = await fetch(url, { signal, credentials: 'omit', priority: 'low' });
    if (!response.ok) throw new Error(`Moodboard search update unavailable (${response.status}).`);
    const text = await response.text();
    if (text.length > 4 * 1024 * 1024) throw new Error('Moodboard search update is too large.');
    return parseMoodboardSearchSnapshot(JSON.parse(text));
}
