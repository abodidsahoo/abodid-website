import { parseMoodboardSearchItem } from './moodboardSearchSnapshot.js';

export function getMoodboardSemanticSearchUrl(supabaseUrl) {
    return supabaseUrl ? `${supabaseUrl.replace(/\/$/, '')}/functions/v1/moodboard-search?forceFunctionRegion=ap-south-1` : '';
}

export async function fetchMoodboardSemanticSearch(query, signal, endpoint = '/api/moodboard-search', apiKey = '') {
    const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...(apiKey ? { apikey: apiKey, Authorization: `Bearer ${apiKey}` } : {}) },
        body: JSON.stringify({ query }), signal, credentials: 'omit',
    });
    let body;
    try { body = await response.json(); }
    catch { throw new Error('Search is unavailable. Please try again.'); }
    if (!response.ok) throw new Error(body?.error || 'Search is unavailable. Try again.');
    if (!Array.isArray(body?.items) || body.items.length > 200) throw new Error('Search returned an invalid result.');
    const ids = new Set();
    const items = body.items.map((item) => {
        const parsed = parseMoodboardSearchItem(item);
        if (!parsed.imageUrl || !parsed.thumbnailUrl || ids.has(parsed.id)) throw new Error('Search returned an invalid image.');
        ids.add(parsed.id);
        return parsed;
    });
    return { items, generatedAt: Number.isFinite(Date.parse(body.generatedAt)) ? Date.parse(body.generatedAt) : Date.now() };
}
