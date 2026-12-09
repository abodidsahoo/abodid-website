import { siteDirectory, knowledgeLinks } from '../data/siteDirectory.js';
import { pages, sections } from './siteNavigation.js';
import { isPathExcluded } from './searchVisibility.ts';
import { storytellingProjects } from './homeStorytellingContent.ts';
import { researchProjects } from '../data/researchPortfolio.ts';
import { getLabExperiments } from '../data/labExperiments.ts';
import {
  getAllPhotography,
  getAllPosts,
  getFilms,
  getResearchPapers,
  getResearchProjects,
} from './services/content.ts';
import { createSupabaseServiceClient, parseMarkdownNote } from './vault-rag.js';
import { publicNotesQuery, serializeCoachingNote } from './obsidian-coaching-server.js';
import { textOnlyCoachingMarkdown } from './obsidian-coaching-content.js';

const CACHE_TTL_MS = 60_000;

const SERVICE_PATHS = new Set([
  '/services',
  '/consulting',
  '/collaboration',
  '/studio',
  '/licensing',
  '/video-editing-mentor',
  '/obsidian-coaching',
  '/obsidian-tutoring',
  '/obsidian-for-founders',
  '/obsidian-for-filmmakers',
  '/obsidian-for-researchers',
  '/obsidian-for-writers',
]);

const TOOL_PATHS = new Set([
  '/tools',
  '/tools/youtube-downloader',
  '/creative-tech-toolkit',
  '/moodboard',
  '/system-manual',
  '/notes',
  '/obsidian-vault',
  '/obsidian-vault/directory',
]);

const EXTRA_PUBLIC_ITEMS = [
  {
    title: 'Explore my public notes',
    type: 'Tool',
    href: '/notes',
    excerpt: 'Search thoughts, questions and research across published Obsidian notes with AI synthesis.',
    tags: ['notes', 'obsidian', 'search', 'archive'],
  },
  {
    title: 'Obsidian coaching for founders & directors',
    type: 'Service',
    href: '/obsidian-coaching',
    excerpt: 'One-to-one Obsidian coaching and private knowledge architecture for executives, directors and founders.',
    tags: ['obsidian', 'coaching', 'executives', 'founders', 'directors'],
  },
  {
    title: 'YouTube Downloader',
    type: 'Tool',
    href: '/tools/youtube-downloader',
    excerpt: 'Extract clean YouTube video and audio streams directly in the browser.',
    tags: ['youtube', 'video', 'audio', 'utility', 'tool'],
  },
];

function cleanText(value, maxLength = 180) {
  const normalized = String(value || '').replace(/\s+/g, ' ').trim();
  if (!normalized || normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function classifyPath(href) {
  if (SERVICE_PATHS.has(href)) return 'Service';
  if (TOOL_PATHS.has(href) || href.startsWith('/lab/') || href.startsWith('/tools/')) return 'Tool';
  if (href.includes('workshop') || href.includes('masterclass')) return 'Workshop';
  return 'Page';
}

async function fetchPublicNotes() {
  try {
    const client = createSupabaseServiceClient();
    const { data, error } = await publicNotesQuery(client, 'note_title,file_path,slug,tags,markdown_content')
      .order('note_title', { ascending: true })
      .limit(400);
    if (error || !data) return [];
    return data.map((note) => {
      const serialized = serializeCoachingNote(note);
      const plain = textOnlyCoachingMarkdown(parseMarkdownNote(note.markdown_content || '').content);
      return {
        title: serialized.title,
        type: 'Note',
        href: serialized.href,
        excerpt: cleanText(plain, 160),
        tags: serialized.tags,
      };
    });
  } catch {
    return [];
  }
}

export async function buildGlobalSiteSearchIndex() {
  const entries = [];
  const add = (item) => {
    const href = String(item?.href || '').trim();
    const title = String(item?.title || '').trim();
    if (!title || !href.startsWith('/') || isPathExcluded(href)) return;
    entries.push({
      title,
      type: item.type || 'Page',
      href,
      excerpt: cleanText(item.excerpt || '', 160),
      tags: Array.isArray(item.tags) ? item.tags.filter(Boolean).map(String) : [],
    });
  };

  for (const item of EXTRA_PUBLIC_ITEMS) add(item);

  for (const section of sections) {
    for (const key of section.links) {
      const entry = pages[key];
      if (!entry) continue;
      add({
        title: entry.label,
        type: classifyPath(entry.href),
        href: entry.href,
        excerpt: section.name,
        tags: String(entry.terms || '').split(/\s+/).filter(Boolean),
      });
    }
  }

  for (const group of siteDirectory) {
    add({
      title: group.title,
      type: classifyPath(group.href),
      href: group.href,
      excerpt: group.description,
      tags: [],
    });
    for (const link of group.links) {
      add({
        title: link.title,
        type: classifyPath(link.href),
        href: link.href,
        excerpt: group.description,
        tags: [group.title],
      });
    }
  }

  for (const link of knowledgeLinks) {
    add({
      title: link.title,
      type: classifyPath(link.href),
      href: link.href,
      excerpt: 'Knowledge systems & Obsidian',
      tags: ['obsidian', 'knowledge'],
    });
  }

  for (const project of storytellingProjects) {
    add({
      title: project.title,
      type: 'Project',
      href: project.href,
      excerpt: project.summary || project.category,
      tags: [...(project.themes || []), project.category].filter(Boolean),
    });
  }

  for (const study of researchProjects) {
    add({
      title: study.title,
      type: 'Research',
      href: `/research/${study.slug}`,
      excerpt: study.premise || study.intro,
      tags: [...(study.themes || []), study.metaValue].filter(Boolean),
    });
  }

  const [researchRes, papersRes, labRes, postsRes, photoRes, filmsRes, notesRes] = await Promise.allSettled([
    getResearchProjects(),
    getResearchPapers(),
    getLabExperiments(),
    getAllPosts(),
    getAllPhotography(),
    getFilms(),
    fetchPublicNotes(),
  ]);

  if (researchRes.status === 'fulfilled') {
    for (const item of researchRes.value) {
      if (item?.published === false || item?.visible === false) continue;
      add({
        title: item.title,
        type: 'Research',
        href: item.href || `/research/${item.slug}`,
        excerpt: item.description || item.outcome || item.genre,
        tags: item.tags,
      });
    }
  }

  if (papersRes.status === 'fulfilled') {
    for (const paper of papersRes.value) {
      if (paper?.published === false) continue;
      add({
        title: paper.title,
        type: 'Research',
        href: `/research-papers/${paper.slug}`,
        excerpt: paper.description || paper.abstract || paper.journal,
        tags: paper.tags,
      });
    }
  }

  if (labRes.status === 'fulfilled') {
    for (const exp of labRes.value) {
      add({
        title: exp.title,
        type: 'Tool',
        href: exp.href,
        excerpt: exp.description || exp.discipline,
        tags: [exp.discipline, exp.outcome].filter(Boolean),
      });
    }
  }

  if (postsRes.status === 'fulfilled') {
    for (const post of postsRes.value) {
      if (post?.published === false) continue;
      add({
        title: post.title,
        type: 'Writing',
        href: post.href || `/blog/${post.slug}`,
        excerpt: post.description || '',
        tags: [...(post.tags || []), ...(Array.isArray(post.category) ? post.category : [])],
      });
    }
  }

  if (photoRes.status === 'fulfilled') {
    for (const series of photoRes.value) {
      if (series?.published === false) continue;
      add({
        title: series.title,
        type: 'Photography',
        href: series.href || `/photography/${series.slug}`,
        excerpt: series.category || 'Photographic series',
        tags: series.tags,
      });
    }
  }

  if (filmsRes.status === 'fulfilled') {
    for (const film of filmsRes.value) {
      if (film?.published === false) continue;
      add({
        title: film.title,
        type: 'Film',
        href: `/films/${film.slug}`,
        excerpt: film.description || (film.year ? `Film · ${film.year}` : 'Moving image'),
        tags: [...(film.categories || []), ...(film.roles || [])],
      });
    }
  }

  if (notesRes.status === 'fulfilled') {
    for (const note of notesRes.value) add(note);
  }

  const byHref = new Map();
  for (const item of entries) {
    const existing = byHref.get(item.href);
    if (!existing) {
      byHref.set(item.href, item);
      continue;
    }
    if (!existing.excerpt && item.excerpt) existing.excerpt = item.excerpt;
    if (item.tags.length) {
      existing.tags = [...new Set([...existing.tags, ...item.tags])];
    }
  }

  return [...byHref.values()];
}

export async function getGlobalSiteSearchIndex() {
  const now = Date.now();
  const cached = globalThis.__abodidGlobalSearchCache;
  if (cached && now - cached.createdAt < CACHE_TTL_MS) {
    return cached.items;
  }
  const items = await buildGlobalSiteSearchIndex();
  globalThis.__abodidGlobalSearchCache = { createdAt: now, items };
  return items;
}
