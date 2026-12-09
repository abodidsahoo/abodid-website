export const MOODBOARD_EMBEDDING_MODEL = 'openai/text-embedding-3-small';
export const MOODBOARD_EMBEDDING_DIMENSIONS = 1536;

export function validMoodboardEmbedding(value: unknown): value is number[] {
    return Array.isArray(value) && value.length === MOODBOARD_EMBEDDING_DIMENSIONS
        && value.every((part) => typeof part === 'number' && Number.isFinite(part))
        && value.some((part) => part !== 0);
}

export async function embedMoodboardText(inputs: string[], apiKey: string, fetchImpl = fetch): Promise<number[][]> {
    if (!apiKey) throw new Error('Moodboard embeddings are not configured.');
    const response = await fetchImpl('https://openrouter.ai/api/v1/embeddings', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://abodid.com',
            'X-Title': 'Abodid Moodboard Search',
        },
        body: JSON.stringify({ model: MOODBOARD_EMBEDDING_MODEL, input: inputs, dimensions: MOODBOARD_EMBEDDING_DIMENSIONS }),
        signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) throw new Error(`Embedding provider unavailable (${response.status}).`);
    const payload = await response.json();
    const rows = Array.isArray(payload.data) ? [...payload.data].sort((a, b) => a.index - b.index) : [];
    if (rows.length !== inputs.length || rows.some((row, index) => row.index !== index || !validMoodboardEmbedding(row.embedding))) {
        throw new Error('Embedding provider returned an invalid batch.');
    }
    return rows.map((row) => row.embedding);
}
