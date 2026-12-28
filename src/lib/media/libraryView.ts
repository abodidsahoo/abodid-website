export type MediaFile = { name?: string; objectKey: string; mimeType?: string; fileSize?: number; createdAt?: string; altText?: string; publicUrl?: string; folderPath?: string };
export const mediaType = (file: MediaFile) => {
    const mime = file.mimeType || '';
    if (mime.startsWith('image/')) return 'images';
    if (mime.startsWith('video/')) return 'videos';
    if (mime.startsWith('audio/')) return 'audio';
    if (mime.startsWith('text/') || /pdf|document|presentation|spreadsheet|msword|ms-excel|ms-powerpoint|epub/.test(mime) || /\.(pdf|docx?|pptx?|xlsx?|csv|txt|md|rtf|odt|ods|odp|epub)$/i.test(file.objectKey) || /\.(pdf|docx?|pptx?|xlsx?|csv|txt|md|rtf|odt|ods|odp|epub)$/i.test(file.name || '')) return 'documents';
    return 'other';
};

const normalizeSearchText = (value: string) =>
    value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const collapseRepeats = (value: string) => value.replace(/(.)\1+/g, '$1');

/** Optimal string alignment (Damerau-Levenshtein) with early exit once maxEdits is exceeded. */
const isWithinEditDistance = (a: string, b: string, maxEdits: number) => {
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > maxEdits) return false;
    let prevPrev: number[] | null = null;
    let prev = Array.from({ length: lb + 1 }, (_, index) => index);
    for (let i = 1; i <= la; i += 1) {
        const curr = new Array<number>(lb + 1);
        curr[0] = i;
        let rowMin = curr[0];
        for (let j = 1; j <= lb; j += 1) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;
            let best = Math.min(
                prev[j] + 1,       // deletion
                curr[j - 1] + 1,   // insertion
                prev[j - 1] + cost, // substitution
            );
            if (prevPrev && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                best = Math.min(best, prevPrev[j - 2] + 1); // transposition
            }
            curr[j] = best;
            if (best < rowMin) rowMin = best;
        }
        if (rowMin > maxEdits) return false;
        prevPrev = prev;
        prev = curr;
    }
    return prev[lb] <= maxEdits;
};

/**
 * Keyword matching with light typo, repeated-letter, transposition, and subsequence tolerance
 * (e.g. "devvlin" → "devlin", "portriat" → "portrait", "rsdncy" → "residency").
 */
const fuzzySubsequenceMatch = (token: string, word: string) => {
    if (token.length < 4 || word.length < token.length) return false;
    if (word.includes(token)) return true;
    let ti = 0;
    let first = -1;
    let last = -1;
    for (let wi = 0; wi < word.length && ti < token.length; wi += 1) {
        if (word[wi] === token[ti]) {
            if (first === -1) first = wi;
            last = wi;
            ti += 1;
        }
    }
    if (ti !== token.length) return false;
    const span = last - first + 1;
    return span <= Math.ceil(token.length * 2.2);
};

export type SearchEntry = { text: string; words: string[]; collapsedWords: string[] };

export const buildSearchEntry = (haystack: string): SearchEntry => {
    const text = normalizeSearchText(haystack);
    const words = text.split(/[^a-z0-9]+/).filter(Boolean);
    return { text, words, collapsedWords: words.map(collapseRepeats) };
};

export const matchesSearchEntry = (entry: SearchEntry, query: string) => {
    const normalizedQuery = normalizeSearchText(query).trim();
    if (!normalizedQuery) return true;
    const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
    return tokens.every((token) => {
        if (entry.text.includes(token)) return true;
        if (!/^[a-z0-9]{4,}$/.test(token)) return false;
        const collapsedToken = collapseRepeats(token);
        const maxEdits = token.length >= 7 ? 2 : 1;
        for (let index = 0; index < entry.words.length; index += 1) {
            const word = entry.words[index];
            const collapsedWord = entry.collapsedWords[index];
            if (collapsedWord.includes(collapsedToken)) return true;
            if (fuzzySubsequenceMatch(collapsedToken, collapsedWord)) return true;
            if (isWithinEditDistance(token, word, maxEdits)) return true;
            if (collapsedWord.length > collapsedToken.length && collapsedToken.length >= 5 && isWithinEditDistance(collapsedToken, collapsedWord.slice(0, collapsedToken.length), 1)) {
                return true;
            }
        }
        return false;
    });
};

export const matchesMediaQuery = (haystack: string, query: string) =>
    matchesSearchEntry(buildSearchEntry(haystack), query);

export const fileSearchHaystack = (file: MediaFile) =>
    `${file.name || ''} ${file.folderPath || ''} ${file.altText || ''} ${file.publicUrl || ''}`;

export const filterLibraryFiles = <T extends MediaFile>(files: T[], { type = 'all', sort = 'date-desc', query = '' } = {}) => {
    return files.filter((file) => (type === 'all' || mediaType(file) === type) && matchesMediaQuery(fileSearchHaystack(file), query))
        .sort((a, b) => {
            let result = 0;
            if (sort.startsWith('name')) result = (a.name || a.objectKey).localeCompare(b.name || b.objectKey, undefined, { numeric: true });
            else if (sort.startsWith('size')) result = Number(a.fileSize || 0) - Number(b.fileSize || 0);
            else result = (new Date(a.createdAt || 0).getTime() || 0) - (new Date(b.createdAt || 0).getTime() || 0);
            if (sort.endsWith('desc')) result *= -1;
            return result || a.objectKey.localeCompare(b.objectKey);
        });
};
