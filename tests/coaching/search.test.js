import { describe, expect, it } from 'vitest';
import { createCoachingSearchIndex, noteSearchText } from '../../src/lib/obsidian-coaching-search.js';

const note = (slug, title, markdown) => ({ slug, title, markdown, tags: [], href: `/obsidian-vault/${slug}` });

describe('instant public-note search', () => {
  it('finds tag-only and topic-only matches with fuzzy words and highlight offsets', () => {
    const index = createCoachingSearchIndex([
      { ...note('tagged', 'A daily record', 'Everyday observations.'), tags: ['#visual-memory', 'photography'] },
      { ...note('topic', 'A practice', 'An unrelated passage.'), topics: ['cultural memory'] },
    ]);
    const tagged = index.search('#visual-memroy')[0];
    expect(tagged.slug).toBe('tagged');
    expect(tagged.matchType).toBe('tag');
    expect(tagged.tagRanges.map(([a, b]) => tagged.tagText.slice(a, b))).toEqual(['visual', 'memory']);
    expect(index.search('cultural')[0]).toMatchObject({ slug: 'topic', matchType: 'tag' });
  });

  it('orders titles, topics/tags, then body matches and returns each note once', () => {
    const index = createCoachingSearchIndex([
      note('body', 'Everyday rituals', 'Photography practice.'),
      { ...note('tagged', 'Visual diary', 'Photography practice.'), tags: ['photography'] },
      { ...note('title', 'Photography', 'Photography practice.'), tags: ['photography'] },
    ]);
    const found = index.search('photography');
    expect(found.map(result => [result.slug, result.matchType])).toEqual([['title', 'title'], ['tagged', 'tag'], ['body', 'body']]);
    expect(found[0].tagRanges).toHaveLength(1);
    expect(index.search('photography')).toEqual(found);
  });

  it('puts title matches before body matches, with no duplicates and useful excerpts', () => {
    const index = createCoachingSearchIndex([
      note('body', 'Everyday rituals', 'An unrelated introduction. '.repeat(40) + 'Photography connects memory and everyday experience.'),
      note('title', 'Photography and memory', 'Photography appears here too.'),
      note('unrelated', 'Software', 'Making a spreadsheet.'),
    ]);
    const found = index.search('photography');
    expect(found.map(result => result.slug)).toEqual(['title', 'body']);
    expect(found[0].matchType).toBe('title');
    expect(found[0].titleRanges.map(([a, b]) => found[0].title.slice(a, b))).toEqual(['Photography']);
    expect(found[1].matchType).toBe('body');
    expect(found[1].excerpt).toContain('Photography connects memory');
    expect(found[1].excerpt.length).toBeLessThan(250);
    expect(found[1].excerptRanges.map(([a, b]) => found[1].excerpt.slice(a, b))).toEqual(['Photography']);
  });

  it.each(['photgraphy', 'photogrpahy', 'photografhy', 'photogra'])('finds typo/prefix %s inside a body', query => {
    const index = createCoachingSearchIndex([note('one', 'A visual diary', 'This is a photography practice.')]);
    expect(index.search(query).map(result => result.slug)).toEqual(['one']);
  });

  it('ranks exact titles ahead of fuzzy titles and multi-word matches ahead of partial ones', () => {
    const index = createCoachingSearchIndex([
      note('fuzzy', 'Memori', ''), note('exact', 'Memory', ''),
      note('partial', 'Photography', ''), note('complete', 'Photography and memory', ''),
    ]);
    expect(index.search('memory')[0].slug).toBe('exact');
    expect(index.search('photography and memory')[0].slug).toBe('complete');
  });

  it('matches accents, case and Unicode while preserving the displayed highlight offsets', () => {
    const index = createCoachingSearchIndex([note('one', 'Café — स्मृति', 'A cafe memory.')]);
    const result = index.search('CAFE')[0];
    expect(result.title.slice(...result.titleRanges[0])).toBe('Café');
    expect(index.search('स्मृति')[0].slug).toBe('one');
  });

  it('does not fabricate semantic matches, treats punctuation as text and avoids fuzzy short-word noise', () => {
    const index = createCoachingSearchIndex([note('one', 'Birds', 'Flying over the sea.')]);
    expect(index.search('photography')).toEqual([]);
    expect(index.search('[')).toEqual([]);
    expect(index.search('xyz')).toEqual([]);
    expect(index.search('b')).toEqual([]);
  });

  it('searches visible note text, excluding frontmatter, embeds and hidden HTML', () => {
    const markdown = '---\ninternal: hiddenmetadata\n---\n# A heading\n\n[[memory|Remembering]] and [writing](https://example.com/privateurl).\n![[hiddenasset.png]]\n<script>hiddenjavascript</script>\n<!-- hiddencomment -->';
    const text = noteSearchText(markdown);
    expect(text).toContain('Remembering and writing');
    expect(text).not.toMatch(/hidden|privateurl/);
  });
});
