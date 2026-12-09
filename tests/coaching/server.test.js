import { beforeEach, describe, expect, it, vi } from 'vitest';

const ai = vi.hoisted(() => ({ createEmbedding: vi.fn(), createVaultAnswer: vi.fn() }));
vi.mock('../../src/lib/vault-rag.js', async () => ({
  ...ai,
  createSupabaseServiceClient: vi.fn(),
  parseMarkdownNote: (await import('gray-matter')).default,
  extractKeywordTerms: text => text.split(' '),
  mergeRetrievedRows: (vector, keywords) => [...new Map([...vector, ...keywords].map(row => [row.id, row])).values()],
  serializeSource: (row, { citationNumber }) => ({ note_title: row.note_title, href: '/obsidian-vault/public-note', citation_number: citationNumber, excerpt: row.chunk_text }),
}));
import { getCoachingDirectory, getCoachingNote, getCoachingSearchSnapshot, searchCoachingNotes } from '../../src/lib/obsidian-coaching-server.js';

const published = { note_title: 'Public note', file_path: '06-main-notes/public-note.md', slug: 'public-note', tags: ['memory'], markdown_content: 'Original public writing.' };
const publicChunk = { id: 'public', file_path: published.file_path, note_title: 'Public note', chunk_text: 'Public evidence.' };
const revokedChunk = { id: 'revoked', file_path: '06-main-notes/revoked.md', note_title: 'Revoked note', chunk_text: 'This must never reach the model.' };

function database({ notes = [published], chunks = [publicChunk, revokedChunk], note = published, vectorError = null } = {}) {
  const chains = [];
  const client = {
    from: vi.fn(table => {
      const chain = {};
      for (const method of ['select', 'eq', 'or', 'order', 'limit']) chain[method] = vi.fn(() => chain);
      chain.maybeSingle = vi.fn(async () => ({ data: note, error: null }));
      chain.then = (resolve, reject) => Promise.resolve({ data: table === 'obsidian_notes' ? notes : chunks, error: null }).then(resolve, reject);
      chains.push({ table, chain });
      return chain;
    }),
    rpc: vi.fn(async () => ({ data: chunks, error: vectorError })),
  };
  return { client, chains };
}

beforeEach(() => {
  vi.clearAllMocks();
  ai.createEmbedding.mockResolvedValue([.1, .2]);
  ai.createVaultAnswer.mockResolvedValue({ answer: 'A grounded connection [1].' });
});

describe('coaching public boundary', () => {
  it('creates the embedded search snapshot only from explicitly public main notes and strips frontmatter', async () => {
    const { client, chains } = database({ notes: [{ ...published, markdown_content: '---\nprivate_metadata: do not embed\n---\nOriginal public writing.' }] });
    const snapshot = await getCoachingSearchSnapshot(client);
    expect(snapshot[0].markdown).toBe('Original public writing.');
    expect(JSON.stringify(snapshot)).not.toContain('private_metadata');
    expect(chains[0].chain.eq).toHaveBeenCalledWith('is_public', true);
    expect(chains[0].chain.or).toHaveBeenCalledWith(expect.stringContaining('06-main-notes/'));
    expect(ai.createEmbedding).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();
  });
  it('bundles text only, excluding image/media markup, attachment URLs and base64 data', async () => {
    const { client } = database({ notes: [{ ...published, markdown_content: [
      '# Original heading', 'Readable **memory** note.',
      '![A useful caption](https://example.com/heavy-photo.webp)',
      '![Reference caption][photo]', '[photo]: https://example.com/reference-photo.jpg',
      '![[vault-image.png|900]]',
      '<video src="https://example.com/movie.mp4"><source src="clip.mp4"></video>',
      '<img src="data:image/png;base64,VERY_LARGE_IMAGE_PAYLOAD">',
      '<iframe src="https://example.com/embedded-player"></iframe>',
      '<div>Useful HTML text<img src="https://example.com/embedded.jpg"></div>',
      '![Inline caption](data:image/png;base64,ANOTHER_LARGE_IMAGE_PAYLOAD)',
    ].join('\n\n') }] });
    const [snapshot] = await getCoachingSearchSnapshot(client);
    expect(snapshot.markdown).toContain('# Original heading');
    expect(snapshot.markdown).toContain('Readable **memory** note.');
    expect(snapshot.markdown).toContain('A useful caption');
    expect(snapshot.markdown).toContain('Useful HTML text');
    expect(snapshot.markdown).not.toMatch(/!\[|<(?:img|video|iframe|source)\b|base64|heavy-photo|reference-photo|vault-image|movie\.mp4|embedded\.jpg|embedded-player/);
    expect(snapshot.tags).toEqual(['memory']);
  });
  it('requires explicit publication and approved folders for directory and reading', async () => {
    const { client, chains } = database();
    expect(await getCoachingDirectory(client)).toEqual([{ title: 'Public note', slug: 'public-note', href: '/obsidian-vault/public-note', tags: ['memory'] }]);
    expect((await getCoachingNote('public-note', client)).markdown).toBe(published.markdown_content);
    for (const { chain } of chains) {
      expect(chain.eq).toHaveBeenCalledWith('is_public', true);
      expect(chain.or).toHaveBeenCalledWith(expect.stringContaining('file_path.ilike.06-main-notes/'));
    }
    expect(chains[1].chain.eq).toHaveBeenCalledWith('slug', 'public-note');
  });

  it('does not return a revoked chunk or pass it to synthesis, and forces public vector retrieval', async () => {
    const { client, chains } = database();
    const result = await searchCoachingNotes('memory', 'answer', client);
    expect(result.notes).toHaveLength(1);
    expect(result.sources).toHaveLength(1);
    expect(client.rpc).toHaveBeenCalledWith('match_obsidian_chunks', expect.objectContaining({ public_only: true }));
    expect(chains.find(({ table }) => table === 'obsidian_chunks').chain.eq).toHaveBeenCalledWith('is_public', true);
    expect(ai.createVaultAnswer).toHaveBeenCalledWith(expect.objectContaining({ rows: [publicChunk], allowModelKnowledgeFallback: false }));
    expect(JSON.stringify(result)).not.toContain('Revoked');
  });

  it('searches without generating an AI answer', async () => {
    const { client } = database();
    const result = await searchCoachingNotes('memory', 'search', client);
    expect(result.notes).toHaveLength(1);
    expect(ai.createVaultAnswer).not.toHaveBeenCalled();
  });

  it('falls back to keyword results when embeddings are unavailable', async () => {
    ai.createEmbedding.mockRejectedValueOnce(new Error('Embedding offline'));
    const { client } = database();
    const result = await searchCoachingNotes('memory', 'search', client);
    expect(result.semantic).toBe(false);
    expect(result.notes[0].title).toBe('Public note');
  });

  it.each(['Uncited invented writing.', 'Fabricated source [99].'])('withholds invalid synthesis: %s', async answer => {
    ai.createVaultAnswer.mockResolvedValueOnce({ answer });
    const { client } = database();
    const result = await searchCoachingNotes('memory', 'answer', client);
    expect(result.answer).toBe('');
    expect(result.sources).toEqual([]);
  });

  it('does not generate from an empty public archive', async () => {
    const { client } = database({ notes: [] });
    const result = await searchCoachingNotes('memory', 'answer', client);
    expect(result.notes).toEqual([]);
    expect(ai.createVaultAnswer).not.toHaveBeenCalled();
  });

  it('deduplicates multiple passages from the same note into one reference', async () => {
    const secondChunk = { id: 'public-2', file_path: published.file_path, note_title: 'Public note', chunk_text: 'Second passage from the same note.' };
    const { client } = database({ notes: [published], chunks: [publicChunk, secondChunk] });
    const result = await searchCoachingNotes('memory', 'answer', client);
    expect(result.sources).toHaveLength(1);
    expect(result.sources[0].citation_number).toBe(1);
    expect(ai.createVaultAnswer).toHaveBeenCalledWith(expect.objectContaining({
      conciseGuide: true,
      rows: [expect.objectContaining({ file_path: published.file_path })],
    }));
  });
});
