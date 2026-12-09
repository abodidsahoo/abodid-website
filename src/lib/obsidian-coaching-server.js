// A separate public surface over the existing vault index and AI infrastructure.
// Deliberately do not use the directory's legacy GitHub fallback here: publication
// must be explicit in obsidian_notes, including when a chunk index is stale.
import {
  createSupabaseServiceClient, createEmbedding, createVaultAnswer,
  extractKeywordTerms, mergeRetrievedRows, serializeSource, parseMarkdownNote,
} from './vault-rag.js';
import { vaultNoteHref } from './vault-paths.js';
import { textOnlyCoachingMarkdown } from './obsidian-coaching-content.js';

const MAIN_NOTES = 'file_path.ilike.06-main-notes/%,file_path.ilike.6 - Main Notes/%';
const COLUMNS = 'id,note_id,note_title,file_path,folder_path,heading,chunk_index,chunk_text,tags';

export function publicNotesQuery(client, columns) {
  return client.from('obsidian_notes').select(columns).eq('is_public', true).or(MAIN_NOTES);
}

export function serializeCoachingNote(note) {
  const slug = note.slug || note.file_path.split('/').pop().replace(/\.md$/i, '');
  return {
    slug,
    title: note.note_title || slug.replace(/-/g, ' '),
    href: vaultNoteHref(slug.replace(/\?+$/, '')),
    tags: Array.isArray(note.tags) ? note.tags : [],
  };
}

export async function getCoachingDirectory(client = createSupabaseServiceClient()) {
  const { data, error } = await publicNotesQuery(client, 'note_title,file_path,slug,tags')
    .order('note_title', { ascending: true }).limit(2000);
  if (error) throw error;
  return (data || []).map(serializeCoachingNote);
}

// Called while prerendering the page. The resulting public text is bundled in
// HTML, so suggestions, browsing and reading never request a runtime function.
export async function getCoachingSearchSnapshot(client = createSupabaseServiceClient()) {
  const { data, error } = await publicNotesQuery(client, 'note_title,file_path,slug,tags,markdown_content')
    .order('note_title', { ascending: true }).limit(2000);
  if (error) throw error;
  return (data || []).map(note => ({
    ...serializeCoachingNote(note),
    markdown: textOnlyCoachingMarkdown(parseMarkdownNote(note.markdown_content || '').content),
  }));
}

export async function getCoachingNote(slug, client = createSupabaseServiceClient()) {
  const { data, error } = await publicNotesQuery(client, 'note_title,file_path,slug,tags,markdown_content')
    .eq('slug', slug).maybeSingle();
  if (error) throw error;
  return data ? { ...serializeCoachingNote(data), markdown: data.markdown_content || '' } : null;
}

export async function searchCoachingNotes(question, intent, client = createSupabaseServiceClient()) {
  // Recheck publication for every submitted search/answer. Never trust a client
  // filter, a cached directory, or is_public on an independently indexed chunk.
  const { data: publicNotes, error: notesError } = await publicNotesQuery(client, 'note_title,file_path,slug,tags').limit(2000);
  if (notesError) throw notesError;
  const allowed = new Map((publicNotes || []).map(note => [note.file_path, note]));
  const terms = extractKeywordTerms(question).slice(0, 8).map(term => term.replace(/[^\p{L}\p{N}\s_-]/gu, '')).filter(Boolean);
  const keywordPromise = terms.length
    ? client.from('obsidian_chunks').select(COLUMNS).eq('is_public', true)
      .or(terms.flatMap(term => [`note_title.ilike.%${term}%`, `chunk_text.ilike.%${term}%`]).join(',')).limit(24)
    : Promise.resolve({ data: [], error: null });
  const vectorPromise = (async () => {
    const embedding = await createEmbedding(question);
    const { data, error } = await client.rpc('match_obsidian_chunks', {
      query_embedding: embedding, match_count: 24, match_threshold: 0.16,
      public_only: true, tag_filter: null, folder_filter: null, file_path_filter: null,
    });
    if (error) throw error;
    return data || [];
  })();
  const [vector, keyword] = await Promise.allSettled([vectorPromise, keywordPromise]);
  const semantic = vector.status === 'fulfilled';
  const keywordRows = keyword.status === 'fulfilled' && !keyword.value.error ? keyword.value.data || [] : [];
  if (!semantic && (keyword.status === 'rejected' || keyword.value.error)) throw new Error('Search unavailable');
  const mergedRows = mergeRetrievedRows(semantic ? vector.value : [], keywordRows)
    .filter(row => allowed.has(row.file_path));

  // Deduplicate by original note so multiple chunks from one note never produce
  // duplicate reference numbers or duplicate source cards.
  const rowsByNote = new Map();
  for (const row of mergedRows) {
    const existing = rowsByNote.get(row.file_path);
    if (!existing) {
      rowsByNote.set(row.file_path, { ...row });
      continue;
    }
    const extraText = String(row.chunk_text || '').trim();
    if (extraText && !existing.chunk_text.includes(extraText) && existing.chunk_text.length < 1400) {
      existing.chunk_text = `${existing.chunk_text}\n\n${extraText}`.slice(0, 1500);
    }
  }
  const rows = [...rowsByNote.values()].slice(0, 10);

  const unique = new Map();
  for (const row of rows) {
    if (!unique.has(row.file_path)) unique.set(row.file_path, {
      ...serializeCoachingNote(allowed.get(row.file_path)),
      excerpt: String(row.chunk_text || '').slice(0, 350),
    });
  }
  const result = { notes: [...unique.values()], semantic, answer: '', sources: [] };
  if (intent !== 'answer' || !rows.length) return result;

  // Use the existing model configuration and grounding prompt, with general
  // model knowledge explicitly disabled for this demonstration.
  const generated = await createVaultAnswer({
    question, rows, searchQuery: question, history: [], allowModelKnowledgeFallback: false, conciseGuide: true,
  });
  const rawSources = rows.map((row, index) => serializeSource(row, { citationNumber: index + 1, excerptLength: 380 }));
  const citations = [...String(generated.answer || '').matchAll(/\[(\d+)\]/g)].map(match => Number(match[1]));
  // An answer with no valid citation (or any fabricated citation) is withheld.
  if (citations.length && citations.every(number => number > 0 && number <= rawSources.length)) {
    // Renumber cited sources sequentially [1], [2], [3] in order of appearance.
    const renumber = new Map();
    for (const num of citations) {
      if (!renumber.has(num)) renumber.set(num, renumber.size + 1);
    }
    result.answer = String(generated.answer).replace(/\[(\d+)\]/g, (_, raw) => `[${renumber.get(Number(raw))}]`);
    result.sources = [...renumber.entries()].map(([oldNum, newNum]) => ({
      ...rawSources[oldNum - 1],
      citation_number: newNum,
    }));
  }
  return result;
}
