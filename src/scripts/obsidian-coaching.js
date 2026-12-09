import { marked } from 'marked';
import { navigate } from 'astro:transitions/client';
import { createCoachingSearchIndex, noteSearchText } from '../lib/obsidian-coaching-search.js';

const ENDPOINT = '/api/obsidian-coaching';
const bindings = new WeakMap();
const ALLOWED_TAGS = new Set(['P', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'LI', 'STRONG', 'EM', 'DEL', 'BLOCKQUOTE', 'PRE', 'CODE', 'BR', 'HR', 'A', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD']);
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'TEMPLATE']);

function luminance(color) {
  const rgb = String(color).match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  if (!rgb) return null;
  const channels = rgb.slice(1, 4).map(value => {
    const channel = Number(value) / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function createArrowSvg() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ui-control-icon');
  for (const d of ['M5 12h14', 'm12 5 7 7-7 7']) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

// Both notes and model output are untrusted text. Reconstruct a small Markdown
// vocabulary without carrying over HTML attributes, remote images or scripts.
function markdownFragment(markdown, notes = [], citations = false) {
  const byTitle = new Map(notes.flatMap(note => [[note.title.toLowerCase(), note], [note.slug.toLowerCase(), note]]));
  let text = String(markdown || '').replace(/^---\s*\n[\s\S]*?\n---\s*\n/, '');
  text = text.replace(/!?\[\[([^\]]+)\]\]/g, (_, target) => {
    const [destination, alias] = target.split('|');
    const title = destination.replace(/\.md$/i, '').split('#')[0].trim();
    const note = byTitle.get(title.toLowerCase());
    return note ? `[${alias || title}](${note.href})` : alias || title;
  });
  if (citations) text = text.replace(/\[(\d+)\]/g, '[\\[$1\\]](#oc-source-$1)');
  const parsed = new DOMParser().parseFromString(marked.parse(text, { async: false }), 'text/html');
  const fragment = document.createDocumentFragment();
  const copy = (source, destination) => {
    for (const child of source.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) { destination.append(document.createTextNode(child.textContent)); continue; }
      if (child instanceof Element && child.tagName === 'INPUT' && child.getAttribute('type') === 'checkbox') {
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox'; checkbox.disabled = true;
        checkbox.checked = child.hasAttribute('checked');
        checkbox.setAttribute('aria-label', checkbox.checked ? 'Completed task' : 'Incomplete task');
        destination.append(checkbox); continue;
      }
      if (!(child instanceof Element) || DROP_TAGS.has(child.tagName)) continue;
      if (child.tagName === 'IMG') { if (child.getAttribute('alt')) destination.append(document.createTextNode(child.getAttribute('alt'))); continue; }
      const tag = child.tagName === 'H1' ? 'H2' : child.tagName;
      if (!ALLOWED_TAGS.has(tag)) { copy(child, destination); continue; }
      const clean = document.createElement(tag.toLowerCase());
      if (tag === 'OL' && /^\d+$/.test(child.getAttribute('start') || '')) clean.setAttribute('start', child.getAttribute('start'));
      if (['TH', 'TD'].includes(tag) && ['left', 'center', 'right'].includes(child.getAttribute('align'))) clean.style.textAlign = child.getAttribute('align');
      if (tag === 'TH') clean.setAttribute('scope', 'col');
      if (tag === 'A') {
        const href = child.getAttribute('href') || '';
        try {
          const url = new URL(href, location.href);
          if (['http:', 'https:'].includes(url.protocol)) {
            clean.setAttribute('href', url.origin === location.origin ? url.pathname + url.search + url.hash : url.href);
            if (url.origin !== location.origin) clean.setAttribute('rel', 'noopener noreferrer');
            if (url.hash.startsWith('#oc-source-')) clean.className = 'oc-citation';
          }
        } catch { /* Invalid links remain readable text. */ }
      }
      copy(child, clean);
      destination.append(clean);
    }
  };
  copy(parsed.body, fragment);
  return fragment;
}

function initCoaching() {
  const root = document.querySelector('[data-coaching-page]');
  if (!root || (bindings.has(root) && !bindings.get(root).signal.aborted)) return;
  root.dataset.ready = 'true';
  const lifecycle = new AbortController();
  bindings.set(root, lifecycle);
  const options = { signal: lifecycle.signal };
  const find = name => root.querySelector(`[data-coaching-${name}]`);
  const input = find('query');
  const suggestions = find('suggestions');
  const explorer = find('explorer');
  const heading = root.querySelector('#oc-explorer-title');
  const status = find('status');
  const results = find('results');
  const archiveView = find('archive-view');
  const reader = find('reader');
  const noteTitle = find('note-title');
  const archiveTitle = document.title;
  let readerOrigin;
  let currentNote;
  const html = document.documentElement;
  const originalScheme = html.style.colorScheme;
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  const originalThemeColor = themeColorMeta?.getAttribute('content');
  const originalInkOverride = document.body.style.getPropertyValue('--site-palette-ink');
  const themeProbe = document.createElement('span');
  themeProbe.hidden = true;
  themeProbe.setAttribute('aria-hidden', 'true');
  document.body.append(themeProbe);
  let themeFrame;
  function syncTheme() {
    if (lifecycle.signal.aborted) return;
    const shared = getComputedStyle(html);
    themeProbe.style.backgroundColor = shared.getPropertyValue('--site-palette-paper').trim() || shared.getPropertyValue('--bg-canvas').trim();
    themeProbe.style.color = shared.getPropertyValue('--site-palette-ink').trim() || shared.getPropertyValue('--text-primary').trim();
    const resolved = getComputedStyle(themeProbe);
    const paper = luminance(resolved.backgroundColor);
    const ink = luminance(resolved.color);
    if (paper === null || ink === null) return;
    // A published black palette can be selected while data-theme is still
    // "light". Match native fields, the clear control and scrollbars to the
    // actual canvas instead of assuming that attribute describes its colour.
    const scheme = paper > .179 ? 'light' : 'dark';
    if (html.style.colorScheme !== scheme) html.style.colorScheme = scheme;
    themeColorMeta?.setAttribute('content', resolved.backgroundColor);
    const contrast = (Math.max(paper, ink) + .05) / (Math.min(paper, ink) + .05);
    const adjust = contrast < 4.5 && !matchMedia('(forced-colors: active)').matches;
    if (adjust) {
      // CanvasText follows the native scheme selected above, providing black
      // or white without inventing a second saved palette or changing globals.
      document.body.style.setProperty('--site-palette-ink', 'CanvasText');
      document.body.dataset.coachingContrast = 'adjusted';
    } else {
      if (originalInkOverride) document.body.style.setProperty('--site-palette-ink', originalInkOverride);
      else document.body.style.removeProperty('--site-palette-ink');
      delete document.body.dataset.coachingContrast;
    }
  }
  const themeObserver = new MutationObserver(() => {
    cancelAnimationFrame(themeFrame);
    themeFrame = requestAnimationFrame(syncTheme);
  });
  themeObserver.observe(html, { attributes: true, attributeFilter: ['style', 'data-theme', 'data-site-palette'] });
  syncTheme();
  const directory = JSON.parse(root.querySelector('#oc-public-notes')?.textContent || '[]');
  const searchIndex = createCoachingSearchIndex(directory);
  const highlightRanges = new Map();
  const customHighlights = typeof CSS !== 'undefined' && CSS.highlights && typeof Highlight !== 'undefined';
  let activeRequest;
  let searchQuestion = '';
  let suggestionTimer;
  let loadingTimer;
  let highlightTimer;
  let generation = 0;

  const LOADING_MESSAGES = [
    ['Exploring your query…', 'Reading across Abodid’s public notes.'],
    ['Finding connections across your notes…', 'Searching public notes for relevant passages.'],
    ['Connecting ideas…', 'Gathering original sources for synthesis.'],
  ];

  const track = action => {
    // No query text, note content or personal details are sent to analytics.
    window.__abodidAnalytics?.trackInteraction?.('coaching_engagement', action, { section: 'obsidian-coaching' });
  };

  function clearHighlights(group) {
    highlightRanges.set(group, []);
    if (customHighlights) CSS.highlights.delete(`oc-${group}`);
  }

  if (input && explorer && results && archiveView && reader && noteTitle) {
  async function request(url, config = {}) {
    const response = await fetch(url, { ...config, signal: config.signal || lifecycle.signal });
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || 'Something went wrong. Please try again.');
    return payload;
  }
  function loadDirectory() {
    return Promise.resolve(directory);
  }
  function highlightText(element, text, ranges = [], group) {
    element.textContent = text;
    if (!ranges.length) return;
    if (customHighlights) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const textNode = walker.nextNode();
      if (!textNode) return;
      const collected = highlightRanges.get(group) || [];
      ranges.forEach(([start, end]) => {
        const range = new Range();
        range.setStart(textNode, start); range.setEnd(textNode, end);
        collected.push(range);
      });
      highlightRanges.set(group, collected);
    } else {
      // Older browsers get the same visible matches with safe DOM text nodes.
      const fragment = document.createDocumentFragment();
      let offset = 0;
      ranges.forEach(([start, end]) => {
        fragment.append(document.createTextNode(text.slice(offset, start)), node('mark', 'oc-match', text.slice(start, end)));
        offset = end;
      });
      fragment.append(document.createTextNode(text.slice(offset)));
      element.replaceChildren(fragment);
    }
  }
  function paintHighlights(group) {
    if (customHighlights) CSS.highlights.set(`oc-${group}`, new Highlight(...(highlightRanges.get(group) || [])));
  }
  function appendTagMatch(parent, note, group) {
    if (!note.tagRanges?.length) return;
    const metadata = node('span', group === 'quick' ? 'oc-suggestion-excerpt' : 'oc-result-excerpt');
    metadata.append(document.createTextNode('Topics & tags: '));
    const tags = node('span');
    highlightText(tags, note.tagText, note.tagRanges, group);
    metadata.append(tags);
    parent.append(metadata);
  }
  function stopLoading() {
    clearInterval(loadingTimer);
    loadingTimer = undefined;
    const loader = find('loading');
    if (loader) loader.hidden = true;
  }
  function startLoading(intent) {
    stopLoading();
    const loader = find('loading');
    const titleEl = find('loading-title');
    const subEl = find('loading-sub');
    if (!loader || !titleEl || !subEl) return;
    let step = intent === 'answer' ? 0 : 1;
    const apply = () => {
      const [titleText, subText] = LOADING_MESSAGES[step % LOADING_MESSAGES.length];
      titleEl.textContent = titleText;
      subEl.textContent = subText;
    };
    apply();
    root.dataset.notesState = 'loading';
    loader.hidden = false;
    loadingTimer = setInterval(() => {
      step += 1;
      apply();
    }, 1350);
  }
  function reset(title, context = 'Inside the archive', { scroll = false, state = 'browse' } = {}) {
    generation++;
    activeRequest?.abort();
    activeRequest = new AbortController();
    clearTimeout(suggestionTimer);
    stopLoading();
    clearTimeout(highlightTimer);
    suggestions.hidden = true;
    clearHighlights('quick');
    clearHighlights('results');
    root.dataset.notesState = state;
    explorer.hidden = false;
    explorer.removeAttribute('aria-busy');
    if (heading) heading.textContent = title || '';
    find('context').textContent = context;
    results.replaceChildren();
    status.textContent = '';
    status.classList.remove('sr-only');
    find('reader').hidden = true;
    find('answer-panel').hidden = true;
    find('ai-invitation').hidden = true;
    find('answer').disabled = false;
    if (scroll) {
      explorer.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    }
    return { signal: activeRequest.signal, generation };
  }
  function report(error, run) {
    if (!run.signal.aborted && run.generation === generation && !lifecycle.signal.aborted) status.textContent = error.message || 'Please try again shortly.';
  }
  function renderNotes(notes) {
    results.replaceChildren();
    clearHighlights('results');
    const list = node('ul', 'oc-result-list');
    list.setAttribute('role', 'list');
    results.append(list);
    let shown = 0;
    const more = node('button', 'oc-secondary-button', 'Show more notes');
    more.type = 'button';
    const append = () => {
      notes.slice(shown, shown + 40).forEach(note => {
        const item = node('li');
        const button = node('button');
        button.type = 'button';
        const copy = node('span');
        const title = node('span', 'oc-result-title');
        highlightText(title, note.title, note.titleRanges, 'results');
        copy.append(title);
        appendTagMatch(copy, note, 'results');
        if (note.excerpt) {
          const excerpt = node('span', 'oc-result-excerpt');
          highlightText(excerpt, note.excerpt, note.excerptRanges, 'results');
          copy.append(excerpt);
        }
        const arrow = createArrowSvg();
        button.append(copy, arrow);
        button.addEventListener('click', () => openNote(note), options);
        item.append(button);
        list.append(item);
      });
      shown += 40;
      more.hidden = shown >= notes.length;
      paintHighlights('results');
    };
    more.addEventListener('click', () => {
      const firstNewIndex = list.children.length;
      append();
      list.children[firstNewIndex]?.querySelector('button')?.focus();
    }, options);
    results.append(more);
    append();
  }
  async function browse(mode) {
    if (mode === 'surprise' && directory.length) {
      track('surprise');
      await openNote(directory[Math.floor(Math.random() * directory.length)]);
      return;
    }
    const run = reset('', mode === 'topics' ? 'Explore topics' : 'All public notes', { scroll: true });
    try {
      const notes = await loadDirectory();
      if (run.signal.aborted) return;
      track(mode);
      if (!notes.length) { status.textContent = 'No public notes are available just yet. Please come back soon.'; return; }
      if (mode === 'surprise') { await openNote(notes[Math.floor(Math.random() * notes.length)]); return; }
      if (mode === 'topics') {
        const tags = new Map();
        notes.forEach(note => note.tags.forEach(tag => {
          const normalized = String(tag).replace(/^#/, '').trim();
          if (!normalized) return;
          if (!tags.has(normalized)) tags.set(normalized, []);
          tags.get(normalized).push(note);
        }));
        status.textContent = tags.size ? `${tags.size} topics. Pick one and see where it leads.` : 'These notes do not have public topic tags yet. Browse all notes to begin.';
        const topics = node('div', 'oc-topic-list');
        [...tags].sort(([a], [b]) => a.localeCompare(b)).forEach(([tag, matches]) => {
          const button = node('button', '', `${tag.replace(/[-_]/g, ' ')} · ${matches.length}`);
          button.type = 'button';
          button.addEventListener('click', () => {
            reset('', `Topic · ${tag.replace(/[-_]/g, ' ')}`);
            status.textContent = `${matches.length} public notes in this topic.`;
            renderNotes(matches);
            track('topic');
          }, options);
          topics.append(button);
        });
        results.append(topics);
      } else { status.textContent = `${notes.length} public notes. Each one a small part of a bigger picture.`; renderNotes(notes); }
    } catch (error) { report(error, run); }
  }
  function captureReaderOrigin() {
    readerOrigin = {
      x: scrollX, y: scrollY, focus: document.activeElement,
      suggestionsOpen: !suggestions.hidden, suggestionScroll: suggestions.scrollTop,
    };
  }
  function renderReader(note) {
    generation++; activeRequest?.abort(); clearTimeout(suggestionTimer);
    currentNote = note;
    root.dataset.mode = 'reading';
    archiveView.dataset.inactive = '';
    archiveView.inert = true;
    archiveView.setAttribute('aria-hidden', 'true');
    suggestions.hidden = true;
    reader.hidden = false;
    noteTitle.textContent = note.title;
    find('note-content').replaceChildren(markdownFragment(note.markdown, directory));
    find('note-time').textContent = `${Math.max(1, Math.ceil(noteSearchText(note.markdown).split(/\s+/).filter(Boolean).length / 220))} min read`;
    find('canonical').href = note.href;
    find('another-note').disabled = directory.length < 2;
    document.title = `${note.title} | Abodid Sahoo`;
    noteTitle.focus({ preventScroll: true });
    window.scrollTo({ left: 0, top: 0, behavior: 'instant' });
  }
  function restoreArchive() {
    reader.hidden = true;
    delete root.dataset.mode;
    delete archiveView.dataset.inactive;
    archiveView.inert = false;
    archiveView.removeAttribute('aria-hidden');
    document.title = archiveTitle;
    const origin = readerOrigin;
    suggestions.hidden = !origin?.suggestionsOpen;
    requestAnimationFrame(() => {
      if (lifecycle.signal.aborted || root.dataset.mode === 'reading') return;
      if (origin?.focus?.isConnected) origin.focus.focus({ preventScroll: true });
      else input.focus({ preventScroll: true });
      suggestions.scrollTop = origin?.suggestionScroll || 0;
      window.scrollTo({ left: origin?.x || 0, top: origin?.y || 0, behavior: 'instant' });
    });
  }
  async function openNote(note) {
    const original = directory.find(entry => entry.slug === note.slug || entry.href === note.href);
    if (!original) { location.assign(note.href); return; }
    const alreadyReading = root.dataset.mode === 'reading';
    if (!alreadyReading) captureReaderOrigin();
    const url = new URL(location.href);
    url.hash = `note=${encodeURIComponent(original.slug)}`;
    // Astro owns the history index. Its same-page fragment navigation avoids
    // fetching or rebuilding the archive, while keeping browser Back in sync.
    await navigate(url.href, { history: alreadyReading ? 'replace' : 'push', state: { coachingReader: true } });
    if (lifecycle.signal.aborted) return;
    renderReader(original);
    track('note_read');
  }
  async function search(intent = 'answer') {
    const question = intent === 'answer' ? searchQuestion : input.value.trim();
    if (question.length < 2) { input.focus(); return; }
    searchQuestion = question;
    const formattedHeading = question.charAt(0).toUpperCase() + question.slice(1);
    const run = reset(formattedHeading, intent === 'answer' ? 'AI synthesis' : 'Keyword matches', { state: 'loading' });
    explorer.setAttribute('aria-busy', 'true');
    startLoading(intent);
    try {
      const payload = await request(ENDPOINT, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, intent }), signal: run.signal,
      });
      if (run.signal.aborted) return;
      stopLoading();
      const notes = payload.notes || [];
      if (intent === 'answer') {
        if (payload.answer && payload.sources?.length) {
          root.dataset.notesState = 'answer';
          const count = payload.sources.length;
          find('context').textContent = `AI synthesis · Based on ${count} original ${count === 1 ? 'note' : 'notes'}`;
          status.textContent = `${count} original ${count === 1 ? 'note' : 'notes'} referenced.`;
          status.classList.add('sr-only');
          find('answer-text').replaceChildren(markdownFragment(payload.answer, directory, true));
          find('sources').replaceChildren();
          payload.sources.forEach(source => {
            const item = node('li', 'oc-source-item');
            item.id = `oc-source-${source.citation_number}`;
            item.tabIndex = -1;
            const link = node('a', 'oc-source-link');
            if (source.href?.startsWith('/obsidian-vault/')) link.href = source.href;
            const badge = node('span', 'oc-source-badge', String(source.citation_number));
            badge.setAttribute('aria-hidden', 'true');
            const body = node('span', 'oc-source-body');
            const titleEl = node('span', 'oc-source-title', source.note_title);
            body.append(titleEl);
            if (source.excerpt) body.append(node('span', 'oc-source-excerpt', source.excerpt));
            const arrow = node('span', 'oc-source-arrow', '→');
            arrow.setAttribute('aria-hidden', 'true');
            link.append(badge, body, arrow);
            const sourceNote = notes.find(note => note.href === source.href) || directory.find(note => note.href === source.href);
            if (sourceNote) link.addEventListener('click', event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault(); openNote(sourceNote);
            }, options);
            item.append(link);
            find('sources').append(item);
          });
          find('answer-panel').hidden = false;
          find('answer-heading')?.focus({ preventScroll: true });
        } else {
          root.dataset.notesState = 'browse';
          status.classList.remove('sr-only');
          status.textContent = notes.length
            ? `${notes.length} related public ${notes.length === 1 ? 'note' : 'notes'}. Not enough direct cited evidence for an AI synthesis — read the original notes below.`
            : 'No matching public notes this time. Try a broader idea, or explore a topic.';
          renderNotes(notes);
        }
      } else {
        root.dataset.notesState = 'browse';
        status.classList.remove('sr-only');
        status.textContent = notes.length
          ? `${notes.length} keyword-matching public ${notes.length === 1 ? 'note' : 'notes'}.${payload.semantic ? '' : ' Showing keyword matches.'}`
          : 'No matching public notes this time. Try a broader idea, or explore a topic.';
        renderNotes(notes);
        find('ai-invitation').hidden = !notes.length;
      }
      track('ai_answer');
    } catch (error) {
      stopLoading();
      root.dataset.notesState = 'browse';
      status.classList.remove('sr-only');
      if (!run.signal.aborted) results.replaceChildren();
      report(error, run);
    } finally { if (run.generation === generation) explorer.removeAttribute('aria-busy'); }
  }

  find('search').addEventListener('submit', event => {
    event.preventDefault(); searchQuestion = input.value.trim(); search('answer');
  }, options);
  // Keep native implicit Enter submission; browsers handle IME confirmation.
  // There is no custom Enter handler that could submit unfinished composition.
  function showQuickMatches() {
    if (lifecycle.signal.aborted || document.activeElement !== input) return;
    const query = input.value.trim();
    if (query.length < 2) return;
    const matches = searchIndex.search(query);
    const titles = matches.filter(note => note.matchType === 'title');
    const tags = matches.filter(note => note.matchType === 'tag');
    const bodies = matches.filter(note => note.matchType === 'body');
    suggestions.replaceChildren();
    clearHighlights('quick');
    for (const [label, type, entries] of [['Matching titles', 'title', titles], ['Topics & tags', 'tag', tags], ['Inside notes', 'body', bodies]]) {
      if (!entries.length) continue;
      const group = node('section', 'oc-suggestion-group');
      group.dataset.matchType = type;
      group.append(node('p', 'oc-suggestion-heading', `${label} · ${entries.length}`));
      entries.slice(0, 6).forEach(note => {
        const button = node('button');
        button.type = 'button';
        const title = node('span', 'oc-suggestion-title');
        highlightText(title, note.title, note.titleRanges, 'quick');
        button.append(title);
        appendTagMatch(button, note, 'quick');
        if (entries === bodies) {
          const excerpt = node('span', 'oc-suggestion-excerpt');
          highlightText(excerpt, note.excerpt, note.excerptRanges, 'quick');
          button.append(excerpt);
        }
        button.addEventListener('click', () => openNote(note), options);
        group.append(button);
      });
      suggestions.append(group);
    }
    if (matches.length) {
      const all = node('button', 'oc-suggestion-all');
      all.style.display = 'inline-flex';
      all.style.alignItems = 'center';
      all.style.justifyContent = 'space-between';
      all.style.gap = '8px';
      const label = node('span', '', `Show all ${matches.length} keyword matches`);
      all.append(label, createArrowSvg());
      all.type = 'button';
      all.addEventListener('click', () => {
        reset('', 'Keyword matches');
        status.classList.remove('sr-only');
        status.textContent = `${titles.length} title matches · ${tags.length} topic/tag matches · ${bodies.length} matches inside notes. Title matches are listed first.`;
        searchQuestion = query;
        renderNotes(matches);
        find('ai-invitation').hidden = false;
        track('local_search');
      }, options);
      suggestions.append(all);
    } else suggestions.append(node('p', '', 'No keyword matches yet. Press Enter to ask AI across concepts.'));
    paintHighlights('quick');
    suggestions.hidden = false;
    find('quick-status').textContent = `${titles.length} matching titles, ${tags.length} topic/tag matches and ${bodies.length} matches inside notes.`;
  }
  function scheduleQuickMatches() {
    clearTimeout(suggestionTimer);
    const query = input.value.trim();
    find('clear').hidden = !input.value;
    if (query.length < 2) {
      // Only hide once the query drops below two characters; hiding on every
      // keystroke causes the dropdown and underlying links to flicker.
      suggestions.hidden = true;
      clearHighlights('quick');
      find('quick-status').textContent = '';
      return;
    }
    suggestionTimer = setTimeout(showQuickMatches, 60);
  }
  input.addEventListener('input', scheduleQuickMatches, options);
  input.addEventListener('focus', () => {
    if (root.dataset.notesState !== 'answer' && input.value.trim().length >= 2 && suggestions.hidden) {
      scheduleQuickMatches();
    }
  }, options);
  find('clear').addEventListener('click', () => {
    input.value = '';
    scheduleQuickMatches();
    input.focus();
  }, options);
  input.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !suggestions.hidden) {
      // Dismiss suggestions without triggering type=search's native clear.
      event.preventDefault();
      suggestions.hidden = true;
    }
  }, options);
  root.addEventListener('focusout', event => {
    if (!event.relatedTarget || !event.relatedTarget.closest('.oc-search-area')) suggestions.hidden = true;
  }, options);
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.oc-search-area')) suggestions.hidden = true;
  }, options);
  root.querySelectorAll('[data-coaching-discover]').forEach(link => link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); browse(link.dataset.coachingDiscover);
  }, options));
  find('answer').addEventListener('click', () => search('answer'), options);
  find('note-back').addEventListener('click', async () => {
    if (history.state?.coachingReader) history.back();
    else {
      const url = new URL(location.href); url.hash = '';
      await navigate(url.href, { history: 'replace' });
      if (!lifecycle.signal.aborted) restoreArchive();
    }
  }, options);
  find('another-note').addEventListener('click', () => {
    const candidates = directory.filter(note => note.slug !== currentNote?.slug);
    if (candidates.length) openNote(candidates[Math.floor(Math.random() * candidates.length)]);
  }, options);
  find('note-content').addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const linked = directory.find(note => new URL(note.href, location.origin).href === link.href);
    if (linked) { event.preventDefault(); openNote(linked); }
  }, options);
  const noteFromLocation = () => {
    const slug = new URLSearchParams(location.hash.slice(1)).get('note');
    return slug ? directory.find(note => note.slug === slug) : null;
  };
  window.addEventListener('popstate', () => {
    const note = noteFromLocation();
    if (note) {
      if (!readerOrigin) captureReaderOrigin();
      renderReader(note);
    } else if (root.dataset.mode === 'reading') restoreArchive();
  }, options);
  find('answer-text')?.addEventListener('click', event => {
    const link = event.target.closest('a.oc-citation');
    if (!link) return;
    const hash = new URL(link.href, location.href).hash;
    const target = hash ? root.querySelector(hash) : null;
    if (!target) return;
    event.preventDefault();
    root.querySelectorAll('.oc-source-item.is-highlighted').forEach(el => el.classList.remove('is-highlighted'));
    target.classList.add('is-highlighted');
    target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    target.focus({ preventScroll: true });
    clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => target.classList.remove('is-highlighted'), 2200);
  }, options);
  find('close').addEventListener('click', () => {
    generation++; activeRequest?.abort(); stopLoading();
    root.dataset.notesState = 'idle';
    explorer.hidden = true; explorer.removeAttribute('aria-busy');
    input.focus();
  }, options);
  const initialNote = noteFromLocation();
  if (initialNote) { captureReaderOrigin(); renderReader(initialNote); }
  }
  root.querySelectorAll('[data-coaching-booking]').forEach(link => {
    try {
      const url = new URL(link.href);
      url.searchParams.set('timeZone', Intl.DateTimeFormat().resolvedOptions().timeZone);
      link.href = url.href;
    } catch { /* Cal.com also detects the visitor's time zone. */ }
    link.addEventListener('click', () => track('booking_opened'), options);
  });
  const timezone = find('timezone');
  if (timezone) {
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      const format = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: zone });
      const start = new Date(`${date}T${String(timezone.dataset.startHour).padStart(2, '0')}:00:00+05:30`);
      const end = new Date(`${date}T${String(timezone.dataset.endHour).padStart(2, '0')}:00:00+05:30`);
      timezone.textContent = `Proposed hours: 09:00–21:00 IST (${format.format(start)}–${format.format(end)} in ${zone}, today). Available days and times are shown in the calendar.`;
    } catch { /* The server-rendered IST window remains available. */ }
  }
  document.addEventListener('astro:before-swap', () => {
    themeObserver.disconnect(); cancelAnimationFrame(themeFrame); themeProbe.remove();
    html.style.colorScheme = originalScheme;
    if (originalThemeColor) themeColorMeta?.setAttribute('content', originalThemeColor);
    if (originalInkOverride) document.body.style.setProperty('--site-palette-ink', originalInkOverride);
    else document.body.style.removeProperty('--site-palette-ink');
    delete document.body.dataset.coachingContrast;
    lifecycle.abort(); activeRequest?.abort(); clearTimeout(suggestionTimer); clearInterval(loadingTimer); clearTimeout(highlightTimer);
    clearHighlights('quick'); clearHighlights('results');
  }, { once: true, signal: lifecycle.signal });
}

initCoaching();
document.addEventListener('astro:page-load', initCoaching);
