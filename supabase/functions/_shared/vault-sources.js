export function groupSourcesByNote(sources) {
  const groups = new Map();

  for (const source of sources) {
    if (!source.is_cited) continue;
    const key = source.note_id || source.href || source.note_title;
    if (!key) continue;

    if (!groups.has(key)) {
      groups.set(key, {
        note_id: source.note_id,
        note_title: source.note_title,
        href: source.href,
        citations: [],
      });
    }

    const group = groups.get(key);
    if (
      Number.isInteger(source.citation_number) &&
      !group.citations.includes(source.citation_number)
    ) {
      group.citations.push(source.citation_number);
    }
  }

  return Array.from(groups.values()).map((group) => ({
    ...group,
    citations: group.citations.sort((a, b) => a - b),
  }));
}

export function remapVisibleCitations(answer, sources) {
  const sourceByOriginalCitation = new Map();
  for (const source of sources) {
    if (Number.isInteger(source.citation_number)) {
      sourceByOriginalCitation.set(source.citation_number, source);
    }
  }

  const originalToVisible = new Map();
  let nextCitation = 1;
  const remappedAnswer = String(answer || "").replace(/\[(\d+)\]/g, (match, rawNumber) => {
    const originalNumber = Number.parseInt(rawNumber, 10);
    if (!sourceByOriginalCitation.has(originalNumber)) return match;

    if (!originalToVisible.has(originalNumber)) {
      originalToVisible.set(originalNumber, nextCitation);
      nextCitation += 1;
    }

    return `[${originalToVisible.get(originalNumber)}]`;
  });

  const remappedSources = sources.map((source) => {
    const originalCitation = source.citation_number;
    const visibleCitation = originalToVisible.get(originalCitation);
    return {
      ...source,
      retrieval_rank: originalCitation,
      citation_number: visibleCitation || null,
      is_cited: Number.isInteger(visibleCitation),
    };
  });

  return {
    answer: remappedAnswer,
    sources: remappedSources,
  };
}

