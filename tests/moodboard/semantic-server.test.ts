import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), embed: vi.fn() }));
vi.mock('../../src/lib/supabaseServer', () => ({ createSupabaseServiceClient: () => ({ rpc: mocks.rpc }) }));
vi.mock('../../supabase/functions/_shared/moodboard-embeddings', async (original) => ({
    ...await original<object>(), embedMoodboardText: mocks.embed,
}));
import { normalizeMoodboardQuestion, searchMoodboard } from '../../src/lib/moodboard/semanticSearchServer';

const request = (query: unknown) => new Request('https://abodid.com/api/moodboard-search', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }),
});
beforeEach(() => { mocks.rpc.mockReset(); mocks.embed.mockReset(); vi.stubEnv('OPENROUTER_API_KEY', 'test-only-key'); });

describe('semantic search freshness and validation', () => {
    it('rejects malformed questions before database or paid calls', async () => {
        for (const query of ['', 'a', 5, 'q'.repeat(501)]) expect((await searchMoodboard(request(query))).status).toBe(400);
        expect(mocks.rpc).not.toHaveBeenCalled();
        expect(mocks.embed).not.toHaveBeenCalled();
    });
    it('enforces the durable rate limit before embedding generation', async () => {
        mocks.rpc.mockResolvedValue({ data: { allowed: false, retryAfter: 30 }, error: null });
        expect((await searchMoodboard(request('quiet longing'))).status).toBe(429);
        expect(mocks.embed).not.toHaveBeenCalled();
    });
    it('reuses query vectors but retrieves images again after edits or deletion', async () => {
        let retrievals = 0;
        mocks.rpc.mockImplementation(async (name) => {
            if (name === 'lookup_moodboard_semantic_search') return { data: { allowed: true, cached: true, items: ++retrievals === 1 ? [{ id: 'old' }] : [] } };
            throw Error(name);
        });
        expect((await searchMoodboard(request('fresh-cache-probe'))).body.items).toEqual([{ id: 'old' }]);
        expect((await searchMoodboard(request('fresh-cache-probe'))).body.items).toEqual([]);
        expect(retrievals).toBe(2);
        expect(mocks.embed).not.toHaveBeenCalled();
    });
    it('embeds an uncached question once and stores its vector with a fresh retrieval', async () => {
        mocks.embed.mockResolvedValue([Array(1536).fill(1)]);
        mocks.rpc.mockImplementation(async (name) => {
            if (name === 'lookup_moodboard_semantic_search') return { data: { allowed: true, cached: false } };
            if (name === 'finish_moodboard_semantic_search') return { data: { items: [{ id: 'fresh' }] } };
            throw Error(name);
        });
        const result = await searchMoodboard(request('uncached one-off example'));
        expect(result.body.items).toEqual([{ id: 'fresh' }]);
        expect(result.body.cached).toBe(false);
        expect(mocks.embed).toHaveBeenCalledTimes(1);
        expect(mocks.rpc).toHaveBeenCalledTimes(2);
    });
    it('normalizes questions without applying the keyword search ASCII reduction', () => {
        expect(normalizeMoodboardQuestion('  Quiet   LONGING  ')).toBe('quiet longing');
        expect(normalizeMoodboardQuestion('静かな 愛')).toBe('静かな 愛');
    });
});
