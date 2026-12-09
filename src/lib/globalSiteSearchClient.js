export const RECENT_SEARCHES_KEY = 'abodid-global-recent-searches-v1';

export const SUGGESTED_SEARCHES = [
  'Obsidian coaching',
  'Selected work',
  'Punctum',
  'Photography',
  'Research papers',
  'YouTube Downloader',
];

export function foldSearchText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeWords(value) {
  return foldSearchText(value)
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitWords(value) {
  const normalized = normalizeWords(value);
  return normalized ? normalized.split(' ') : [];
}

function containsWholePhrase(haystack, needle) {
  if (!haystack || !needle) return false;
  if (haystack === needle) return true;
  const padded = ` ${haystack} `;
  return padded.includes(` ${needle} `);
}

function startsWithPhrase(haystack, needle) {
  if (!haystack || !needle) return false;
  return haystack === needle || haystack.startsWith(`${needle} `);
}

function subsequenceScore(query, target) {
  if (!query || !target) return 0;
  let qIdx = 0;
  for (let tIdx = 0; tIdx < target.length && qIdx < query.length; tIdx++) {
    if (target[tIdx] === query[qIdx]) qIdx++;
  }
  return qIdx === query.length ? Math.max(1, 20 - (target.length - query.length) * 0.25) : 0;
}

const TYPE_PRIORITY = {
  Page: 8,
  Service: 8,
  Work: 7,
  Project: 7,
  Research: 6,
  Workshop: 6,
  Tool: 6,
  Photography: 5,
  Film: 5,
  Writing: 4,
  Note: 2,
};

export function searchSiteItems(items, rawQuery, limit = items.length) {
  const query = foldSearchText(rawQuery);
  const queryNorm = normalizeWords(rawQuery);
  if (!query && !queryNorm) return [];

  const terms = splitWords(rawQuery);
  const effectiveQuery = queryNorm || query;
  const isSingleChar = effectiveQuery.length === 1;
  const scored = [];

  for (const item of items) {
    const titleRaw = foldSearchText(item.title);
    const titleNorm = normalizeWords(item.title);
    const titleWords = splitWords(item.title);
    const typeNorm = normalizeWords(item.type);
    const tagsRaw = (Array.isArray(item.tags) ? item.tags : []).map((t) => normalizeWords(t)).filter(Boolean);
    const tagsJoined = tagsRaw.join(' ');
    const tagsWords = splitWords(tagsJoined);
    const excerptNorm = normalizeWords(item.excerpt);
    const excerptWords = splitWords(item.excerpt);
    const combinedNorm = `${titleNorm} ${typeNorm} ${tagsJoined} ${excerptNorm}`.trim();

    let titleScore = 0;

    // Tier 1 (highest): exact title match, exact word-prefix, whole-word title phrase, or partial title
    if (titleRaw === query || (queryNorm && titleNorm === queryNorm)) {
      titleScore = 10_000;
    } else if (queryNorm && startsWithPhrase(titleNorm, queryNorm)) {
      titleScore = 6_500;
    } else if (queryNorm && containsWholePhrase(titleNorm, queryNorm)) {
      titleScore = 4_800;
    } else if (titleRaw.startsWith(query) || (queryNorm && titleNorm.startsWith(queryNorm))) {
      titleScore = 3_600;
    } else if (terms.length > 0 && terms.every((term) => titleWords.includes(term))) {
      titleScore = 3_200;
    } else if (!isSingleChar && terms.length > 0 && terms.every((term) => titleWords.some((w) => w.startsWith(term)))) {
      titleScore = 2_200;
    } else if (!isSingleChar && titleNorm.includes(effectiveQuery)) {
      titleScore = 1_200;
    }

    let metaScore = 0;
    // Tier 2: whole-word / exact type & tag matches (never allowed to flip strong title matches)
    if (queryNorm && (typeNorm === queryNorm || tagsRaw.some((tag) => tag === queryNorm))) {
      metaScore = 800;
    } else if (!isSingleChar && terms.length > 0 && terms.every((term) => `${titleNorm} ${typeNorm} ${tagsJoined}`.includes(term))) {
      const exactTagOrTypeHits = terms.filter((term) => typeNorm.split(' ').includes(term) || tagsWords.includes(term)).length;
      metaScore = 320 + exactTagOrTypeHits * 80;
    }

    let contentScore = 0;
    // Tier 3: incidental content/excerpt matches (strictly below title and exact tag/type matches)
    if (!isSingleChar && terms.length > 0) {
      const allTermsPresent = terms.every((term) => combinedNorm.includes(term));
      let wordHitsInTitle = 0;
      let prefixHitsInTitle = 0;
      let excerptWordHits = 0;

      for (const term of terms) {
        if (titleWords.includes(term)) wordHitsInTitle += 1;
        else if (titleWords.some((w) => w.startsWith(term))) prefixHitsInTitle += 1;
        else if (excerptWords.includes(term) || excerptWords.some((w) => w.startsWith(term))) excerptWordHits += 1;
      }

      if (allTermsPresent) contentScore += 140;
      contentScore += wordHitsInTitle * 90 + prefixHitsInTitle * 45 + Math.min(excerptWordHits, terms.length) * 18;
    } else if (isSingleChar && titleScore === 0) {
      if (titleWords.some((w) => w.startsWith(effectiveQuery)) || typeNorm.startsWith(effectiveQuery)) {
        contentScore = 200;
      }
    }

    let score = titleScore > 0 ? titleScore : Math.max(metaScore, contentScore);

    // Tier 4: conservative typo-tolerant title subsequence fallback
    if (score === 0 && effectiveQuery.length >= 3) {
      const compactQuery = effectiveQuery.replace(/\s+/g, '');
      const compactTitle = titleNorm.replace(/\s+/g, '');
      if (compactTitle[0] === compactQuery[0] && Math.abs(compactTitle.length - compactQuery.length) <= 14) {
        const fuzzy = subsequenceScore(compactQuery, compactTitle);
        if (fuzzy > 0) score = fuzzy;
      }
    }

    if (score > 0) {
      // Within the same relevance tier, prefer higher title word coverage, concise canonical titles, and Page/Project/Service types.
      const coverageBonus = titleWords.length
        ? Math.round((terms.filter((t) => titleWords.some((w) => w.startsWith(t))).length / titleWords.length) * 240)
        : 0;
      const brevityBonus = Math.max(0, 40 - Math.min(40, titleWords.length * 4));
      const kindBonus = TYPE_PRIORITY[item.type] || 0;
      scored.push({ item, score: score + coverageBonus + brevityBonus + kindBonus });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return scored.slice(0, limit).map((entry) => entry.item);
}

export function getRecentSearches() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((value) => typeof value === 'string' && value.trim()).slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(query) {
  const clean = String(query || '').trim();
  if (clean.length < 2) return getRecentSearches();
  try {
    const next = [clean, ...getRecentSearches().filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export function clearRecentSearches() {
  try {
    localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Private browsing or blocked storage.
  }
  return [];
}
