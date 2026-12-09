import { createHash, createHmac } from 'node:crypto';
import { embedMoodboardText } from './moodboard-embeddings.ts';

export const normalizeMoodboardQuestion = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

// The database caches vectors only, never image results. Concurrent identical
// uncached questions share the same model call within a server instance.
const pending = new Map<string, Promise<number[]>>();

type SearchOptions = {
    client: { rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{ data: any; error: any }> };
    apiKey: string;
    threshold?: number;
    clientIp?: string;
};

export async function searchMoodboardRequest(request: Request, { client, apiKey, threshold = 0.28, clientIp = 'local' }: SearchOptions) {
    const started = performance.now();
    const rawBody = await request.text();
    if (rawBody.length > 4096) return { status: 400, body: { error: 'Keep your search under 500 characters.' } };
    const body = JSON.parse(rawBody);
    if (typeof body?.query !== 'string' || body.query.length > 500) {
        return { status: 400, body: { error: 'Keep your search under 500 characters.' } };
    }
    const query = normalizeMoodboardQuestion(body.query);
    if (query.length < 2) return { status: 400, body: { error: 'Type at least two characters.' } };
    if (!client || !apiKey) throw new Error('Search configuration unavailable.');
    const queryHash = createHash('sha256').update(query).digest('hex');
    const keyHash = createHmac('sha256', apiKey).update(`moodboard-search:${clientIp}`).digest('hex');
    const { data: prepared, error: prepareError } = await client.rpc('lookup_moodboard_semantic_search', {
        p_key_hash: keyHash, p_query_hash: queryHash, p_query: query, p_threshold: threshold,
    });
    if (prepareError || !prepared) throw new Error('Search preparation failed.');
    if (!prepared.allowed) return { status: 429, body: { error: 'Please wait a moment before searching again.', retryAfter: prepared.retryAfter } };

    let data = prepared;
    const cached = prepared.cached === true;
    if (!cached) {
        let job = pending.get(queryHash);
        if (!job) {
            job = embedMoodboardText([query], apiKey).then(([result]) => result)
                .finally(() => pending.delete(queryHash));
            pending.set(queryHash, job);
        }
        const embedding = await job;
        const result = await client.rpc('finish_moodboard_semantic_search', {
            p_embedding: embedding, p_query_hash: queryHash, p_query: query, p_threshold: threshold,
        });
        if (result.error) throw new Error('Search retrieval failed.');
        data = result.data;
    }
    if (!Array.isArray(data?.items)) throw new Error('Search retrieval failed.');
    return { status: 200, body: { items: data.items, cached, generatedAt: new Date().toISOString(), elapsedMs: Math.round(performance.now() - started) } };
}
