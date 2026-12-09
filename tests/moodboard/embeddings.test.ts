import { describe, expect, it, vi } from 'vitest';
import { embedMoodboardText, validMoodboardEmbedding } from '../../supabase/functions/_shared/moodboard-embeddings';

const vector = (n: number) => Array(1536).fill(n);
describe('moodboard embedding boundary', () => {
    it('associates out-of-order batch results with the correct image', async () => {
        const fetcher = vi.fn().mockResolvedValue(Response.json({ data: [
            { index: 1, embedding: vector(2) }, { index: 0, embedding: vector(1) },
        ] }));
        const result = await embedMoodboardText(['first', 'second'], 'test-key', fetcher);
        expect(result[0][0]).toBe(1);
        expect(result[1][0]).toBe(2);
        expect(JSON.parse(fetcher.mock.calls[0][1].body).input).toEqual(['first', 'second']);
    });
    it('rejects partial, duplicate, non-finite, wrong-dimensional and zero vectors', async () => {
        expect(validMoodboardEmbedding(vector(0))).toBe(false);
        expect(validMoodboardEmbedding(vector(Infinity))).toBe(false);
        expect(validMoodboardEmbedding([1, 2])).toBe(false);
        for (const rows of [
            [{ index: 0, embedding: vector(1) }],
            [{ index: 0, embedding: vector(1) }, { index: 0, embedding: vector(2) }],
        ]) {
            await expect(embedMoodboardText(['one','two'], 'test-key', vi.fn().mockResolvedValue(Response.json({ data: rows })))).rejects.toThrow('invalid batch');
        }
    });
    it('does not expose provider bodies or credentials in errors', async () => {
        await expect(embedMoodboardText(['one'], 'test-key', vi.fn().mockResolvedValue(new Response('private provider body', { status: 429 })))).rejects.toThrow('unavailable (429)');
    });
});
