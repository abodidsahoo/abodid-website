// Small, dependency-free, browser-only search index over the public snapshot.
// Offsets always refer to the original displayed text, including accented words.
const STOP_WORDS = new Set('a an and are as at be by for from how in is it of on or that the this to was what when where which who why with'.split(' '));
const fold = text => String(text).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

export function noteSearchText(markdown) {
  return String(markdown || '')
    .replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[\[[^\]]+\]\]/g, ' ')
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => alias || target)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/(?:^|\n)\s*(?:#{1,6}|>|[-*+])\s+/g, ' ')
    .replace(/[`*_~|]/g, '')
    .replace(/\s+/g, ' ').trim();
}

function words(text) {
  return [...text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map(match => ({ word: fold(match[0]), start: match.index, end: match.index + match[0].length }));
}

// Bounded optimal-string-alignment distance: insertion, deletion, substitution
// and adjacent transposition. Short queries use exact/prefix matches only.
function distance(a, b, maximum) {
  if (Math.abs(a.length - b.length) > maximum) return maximum + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  let beforePrevious;
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let minimum = i;
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) current[j] = Math.min(current[j], beforePrevious[j - 2] + 1);
      minimum = Math.min(minimum, current[j]);
    }
    if (minimum > maximum) return maximum + 1;
    beforePrevious = previous;
    previous = current;
  }
  return previous[b.length];
}

function quality(term, word) {
  if (term === word) return 1;
  if (word.startsWith(term)) return .88;
  if (term.length < 4 || term.length > 32 || word.length > 32) return 0;
  const maximum = term.length >= 8 ? 2 : 1;
  const edits = distance(term, word, maximum);
  return edits <= maximum ? (edits === 1 ? .74 : .55) : 0;
}

function ranges(matches) {
  const sorted = matches.map(({ start, end }) => [start, end]).sort((a, b) => a[0] - b[0]);
  return sorted.filter((range, index) => !index || range[0] !== sorted[index - 1][0] || range[1] !== sorted[index - 1][1]);
}

function excerpt(text, matches) {
  if (!matches.length) return { excerpt: '', excerptRanges: [] };
  const sorted = [...matches].sort((a, b) => a.start - b.start);
  let best = sorted[0];
  let bestScore = -1;
  let end = 0;
  const counts = new Map();
  for (let start = 0; start < sorted.length; start++) {
    while (end < sorted.length && sorted[end].start - sorted[start].start < 160) {
      counts.set(sorted[end].term, (counts.get(sorted[end].term) || 0) + 1); end++;
    }
    const score = counts.size * 10 + Math.min(end - start, 5);
    if (score > bestScore) { best = sorted[start]; bestScore = score; }
    const count = counts.get(sorted[start].term) - 1;
    if (count) counts.set(sorted[start].term, count); else counts.delete(sorted[start].term);
  }
  let start = Math.max(0, best.start - 55);
  if (start) { const boundary = text.indexOf(' ', start); if (boundary >= 0 && boundary < best.start) start = boundary + 1; }
  let finish = Math.min(text.length, start + 240);
  if (finish < text.length) { const boundary = text.lastIndexOf(' ', finish); if (boundary > best.end) finish = boundary; }
  const prefix = start ? '…' : '';
  return {
    excerpt: prefix + text.slice(start, finish) + (finish < text.length ? '…' : ''),
    excerptRanges: ranges(sorted.filter(match => match.start >= start && match.end <= finish))
      .map(([a, b]) => [a - start + prefix.length, b - start + prefix.length]),
  };
}

export function createCoachingSearchIndex(notes) {
  const documents = notes.map(note => ({
    note, text: noteSearchText(note.markdown),
    // The vault's topic directory is derived from its published tags. Also
    // accept an explicit topics array without changing the saved vocabulary.
    tagText: [...new Set([...(Array.isArray(note.tags) ? note.tags : []), ...(Array.isArray(note.topics) ? note.topics : [])]
      .filter(value => typeof value === 'string' && value.trim()).map(value => value.trim()))].join(' · '),
  }));
  const vocabulary = new Map();
  documents.forEach((document, id) => {
    for (const [field, text] of [['title', document.note.title], ['tag', document.tagText], ['body', document.text]]) {
      for (const token of words(text)) {
        if (!vocabulary.has(token.word)) vocabulary.set(token.word, new Map());
        const postings = vocabulary.get(token.word);
        if (!postings.has(id)) postings.set(id, { title: [], tag: [], body: [] });
        postings.get(id)[field].push({ start: token.start, end: token.end });
      }
    }
  });
  const cache = new Map();
  return {
    size: documents.length,
    search(query, limit = Infinity) {
      const normalized = fold(query).trim();
      if (normalized.length < 2) return [];
      if (cache.has(normalized)) return cache.get(normalized).slice(0, limit);
      let terms = [...new Set(words(normalized).map(token => token.word))].slice(0, 12);
      if (terms.length > 1) terms = terms.filter(term => !STOP_WORDS.has(term));
      if (!terms.length) return [];
      const matches = new Map();
      for (const term of terms) {
        for (const [word, postings] of vocabulary) {
          const weight = quality(term, word);
          if (!weight) continue;
          for (const [id, occurrence] of postings) {
            if (!matches.has(id)) matches.set(id, { title: [], tag: [], body: [], terms: new Set(), titleTerms: new Set(), titleWeights: new Map(), tagWeights: new Map(), bodyWeights: new Map(), bodyCounts: new Map() });
            const match = matches.get(id);
            match.terms.add(term);
            if (occurrence.title.length) {
              match.titleTerms.add(term);
              match.titleWeights.set(term, Math.max(match.titleWeights.get(term) || 0, weight));
            }
            if (occurrence.body.length) {
              match.bodyWeights.set(term, Math.max(match.bodyWeights.get(term) || 0, weight));
              match.bodyCounts.set(term, Math.min((match.bodyCounts.get(term) || 0) + occurrence.body.length, 4));
            }
            if (occurrence.tag.length) match.tagWeights.set(term, Math.max(match.tagWeights.get(term) || 0, weight));
            match.title.push(...occurrence.title.map(range => ({ ...range, term })));
            match.tag.push(...occurrence.tag.map(range => ({ ...range, term })));
            match.body.push(...occurrence.body.map(range => ({ ...range, term })));
          }
        }
      }
      const result = [...matches].map(([id, match]) => ({
        ...documents[id].note,
        matchType: match.title.length ? 'title' : match.tag.length ? 'tag' : 'body',
        titleRanges: ranges(match.title),
        tagText: documents[id].tagText,
        tagRanges: ranges(match.tag),
        ...excerpt(documents[id].text, match.body),
        coverage: match.terms.size,
        titleCoverage: match.titleTerms.size,
        titleQuality: [...match.titleWeights.values()].reduce((sum, weight) => sum + weight, 0),
        score: [...match.titleWeights.values()].reduce((sum, weight) => sum + weight * 100, 0)
          + [...match.tagWeights.values()].reduce((sum, weight) => sum + weight * 55, 0)
          + [...match.bodyWeights].reduce((sum, [term, weight]) => sum + weight * match.bodyCounts.get(term) * 6, 0)
          + (fold(documents[id].note.title).includes(normalized) ? 200 : 0),
      })).sort((a, b) => ({ title: 0, tag: 1, body: 2 }[a.matchType]) - ({ title: 0, tag: 1, body: 2 }[b.matchType])
        || b.coverage - a.coverage || b.titleCoverage - a.titleCoverage || b.titleQuality - a.titleQuality || b.score - a.score || a.title.localeCompare(b.title));
      if (cache.size >= 32) cache.delete(cache.keys().next().value);
      cache.set(normalized, result);
      return result.slice(0, limit);
    },
  };
}
