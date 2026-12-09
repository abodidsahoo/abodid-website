import { getRuntimeEnv, getOpenRouterHeaders, getVaultEmbeddingModel, getVaultChatModel, isFreeOpenRouterModel, getVaultChatModels, getVaultEmbeddingDimensions, getBooleanEnv, sourceHrefForFilePath, truncateText, serializeSource, prepareContextBlock, createEmbedding, normalizeChatHistory, rewriteVaultSearchQuery, createVaultAnswer, extractKeywordTerms, mergeRetrievedRows, DEFAULT_EMBEDDING_MODEL, DEFAULT_EMBEDDING_DIMENSIONS, DEFAULT_CHAT_MODEL, DEFAULT_CHAT_MODELS, OPENROUTER_BASE_URL, VAULT_SYSTEM_PROMPT } from "../../supabase/functions/_shared/vault-ai.js";
export { getRuntimeEnv, getOpenRouterHeaders, getVaultEmbeddingModel, getVaultChatModel, isFreeOpenRouterModel, getVaultChatModels, getVaultEmbeddingDimensions, getBooleanEnv, sourceHrefForFilePath, truncateText, serializeSource, prepareContextBlock, createEmbedding, normalizeChatHistory, rewriteVaultSearchQuery, createVaultAnswer, extractKeywordTerms, mergeRetrievedRows, DEFAULT_EMBEDDING_MODEL, DEFAULT_EMBEDDING_DIMENSIONS, DEFAULT_CHAT_MODEL, DEFAULT_CHAT_MODELS, OPENROUTER_BASE_URL, VAULT_SYSTEM_PROMPT } from "../../supabase/functions/_shared/vault-ai.js";
import crypto from "node:crypto";
import matter from "gray-matter";
import { createClient } from "@supabase/supabase-js";

const TOKEN_TARGET = 650;
const TOKEN_MIN = 90;
const TOKEN_MAX = 850;
const TOKEN_OVERLAP = 100;
const SENSITIVE_CONTENT_PATTERNS = [
  ["openai_key", /\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b/i],
  ["resend_key", /\bre_[A-Za-z0-9_-]{16,}\b/i],
  [
    "credential_assignment",
    /\b(?:api[_\s-]*key|access[_\s-]*token|auth[_\s-]*token|bearer[_\s-]*token|client[_\s-]*secret|password)\b\s*[:=]\s*["'`]?[A-Za-z0-9_./+=:@-]{8,}/i,
  ],
  ["private_key_block", /-----BEGIN [A-Z ]*PRIVATE KEY-----/i],
];

export function detectSensitiveVaultContent(text) {
  const value = String(text || "");
  return SENSITIVE_CONTENT_PATTERNS.filter(([, pattern]) => pattern.test(value)).map(
    ([label]) => label,
  );
}

export function createSupabaseServiceClient() {
  const supabaseUrl = getRuntimeEnv("PUBLIC_SUPABASE_URL");
  const serviceRoleKey = getRuntimeEnv("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      "Missing PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.",
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export function parseMarkdownNote(markdown) {
  const parsed = matter(markdown || "");
  return {
    frontmatter: parsed.data || {},
    content: parsed.content || "",
  };
}

export function noteTitleFromPath(filePath) {
  const filename = (filePath || "").split("/").pop() || "Untitled";
  return filename.replace(/\.md$/i, "").replace(/-/g, " ").trim() || "Untitled";
}

export function noteSlugFromPath(filePath) {
  const filename = (filePath || "").split("/").pop() || "";
  return filename.replace(/\.md$/i, "").trim();
}

export function noteIdFromPath(filePath) {
  return crypto.createHash("sha1").update(filePath || "").digest("hex");
}

export function folderPathFromFilePath(filePath) {
  const parts = (filePath || "").split("/");
  parts.pop();
  return parts.join("/");
}

export function normalizeTags(...tagInputs) {
  const tags = new Set();

  const addTag = (value) => {
    if (value === null || value === undefined) return;

    if (Array.isArray(value)) {
      value.forEach(addTag);
      return;
    }

    if (typeof value === "object") {
      Object.values(value).forEach(addTag);
      return;
    }

    String(value)
      .split(/[,\n]/)
      .map((tag) => tag.trim())
      .filter(Boolean)
      .forEach((tag) => {
        const cleaned = tag
          .replace(/^#/, "")
          .replace(/^\[\[/, "")
          .replace(/\]\]$/, "")
          .split("|")[0]
          .split("#")[0]
          .replace(/\.md$/i, "")
          .trim();
        if (cleaned) tags.add(cleaned);
      });
  };

  tagInputs.forEach(addTag);
  return Array.from(tags).sort((a, b) => a.localeCompare(b));
}

function firstDefinedFrontmatterValue(frontmatter, keys) {
  for (const key of keys) {
    if (frontmatter?.[key] !== undefined && frontmatter?.[key] !== null) {
      return frontmatter[key];
    }
  }

  const normalizedKeys = new Set(
    keys.map((key) => String(key).toLowerCase().replace(/[\s_-]+/g, "")),
  );
  for (const [key, value] of Object.entries(frontmatter || {})) {
    const normalizedKey = key.toLowerCase().replace(/[\s_-]+/g, "");
    if (normalizedKeys.has(normalizedKey) && value !== undefined && value !== null) {
      return value;
    }
  }
  return undefined;
}

function extractLegacyMetadataLinks(markdown, labelPattern) {
  const values = [];
  const seen = new Set();
  const lines = String(markdown || "").split(/\r?\n/);

  for (const line of lines.slice(0, 12)) {
    const normalizedLine = line
      .trim()
      .replace(/^[-*]\s+/, "")
      .replace(/\*\*|__/g, "");
    const lineMatch = normalizedLine.match(labelPattern);
    if (!lineMatch) continue;

    const wikiLinkPattern = /\[\[([^\]]+)\]\]/g;
    let linkMatch = wikiLinkPattern.exec(lineMatch[1] || "");
    while (linkMatch) {
      const target = normalizeTags(linkMatch[1])[0];
      const key = String(target || "").toLowerCase();
      if (target && !seen.has(key)) {
        seen.add(key);
        values.push(target);
      }
      linkMatch = wikiLinkPattern.exec(lineMatch[1] || "");
    }
  }

  return values;
}

function extractLegacyDate(markdown) {
  for (const line of String(markdown || "").split(/\r?\n/).slice(0, 12)) {
    const normalizedLine = line.trim().replace(/\*\*|__/g, "");
    const labelled = normalizedLine.match(/^date\s*::?\s*(.+)$/i)?.[1];
    if (labelled) return labelled.trim();
    const bare = normalizedLine.match(/^(\d{4}-\d{2}-\d{2})(?:[ T]+\d{1,2}:\d{2}(?::\d{2})?)?$/)?.[0];
    if (bare) return bare.trim();
  }
  return null;
}

export function stripLegacyVaultMetadata(markdown) {
  const lines = String(markdown || "").split(/\r?\n/);
  let index = 0;

  while (index < lines.length) {
    const normalizedLine = lines[index]
      .trim()
      .replace(/^[-*]\s+/, "")
      .replace(/\*\*|__/g, "");
    const isMetadata =
      !normalizedLine ||
      /^(?:date|status|note\s*type|tags|topics|aliases)\s*::?\s*/i.test(normalizedLine) ||
      /^\d{4}-\d{2}-\d{2}(?:[ T]+\d{1,2}:\d{2}(?::\d{2})?)?(?:\s+(?:status|note\s*type|tags|topics)\s*:.*)?$/i.test(normalizedLine);

    if (!isMetadata) break;
    index += 1;
  }

  const remaining = lines.slice(index).join("\n").trimStart();
  return remaining
    .replace(/^(?:\s*<br\s*\/?>|\s*&nbsp;|\s*\r?\n)+/gi, "")
    .trimStart();
}

export function extractVaultNoteMetadata(markdown) {
  const { frontmatter, content } = parseMarkdownNote(markdown);
  const yamlNoteTypes = normalizeTags(
    firstDefinedFrontmatterValue(frontmatter, [
      "noteType",
      "note_type",
      "note-type",
      "Note Type",
      "type",
    ]),
  );
  const noteTypes = yamlNoteTypes.length > 0
    ? yamlNoteTypes
    : extractLegacyMetadataLinks(content, /^note\s*type\s*::?\s*(.*)$/i);
  const yamlTags = normalizeTags(
    frontmatter.topics,
    frontmatter.topic,
    frontmatter.tags,
    frontmatter.tag,
  );
  const tags = yamlTags.length > 0 ? yamlTags : extractExplicitTags(content);
  const yamlDate = firstDefinedFrontmatterValue(frontmatter, [
    "date",
    "created",
    "createdAt",
    "created_at",
    "created-date",
    "Created Date",
  ]);
  const date = yamlDate ?? extractLegacyDate(content);

  return {
    frontmatter,
    content,
    noteTypes,
    tags,
    date: date ?? null,
  };
}

export function extractInlineTags(markdown) {
  const tags = new Set();
  const tagPattern = /(^|\s)#([A-Za-z0-9/_-]{2,})/g;
  let match = tagPattern.exec(markdown || "");

  while (match) {
    tags.add(match[2]);
    match = tagPattern.exec(markdown || "");
  }

  return Array.from(tags);
}

export function normalizeWikiLinkTarget(value) {
  return String(value || "")
    .split("|")[0]
    .split("#")[0]
    .replace(/\.md$/i, "")
    .trim()
    .toLowerCase();
}

export function extractWikiLinks(markdown) {
  const links = new Set();
  const wikiLinkPattern = /(!?)\[\[([^\]]+)\]\]/g;
  let match = wikiLinkPattern.exec(markdown || "");

  while (match) {
    const isEmbed = match[1] === "!";
    const target = normalizeWikiLinkTarget(match[2]);
    if (!isEmbed && target) links.add(target);
    match = wikiLinkPattern.exec(markdown || "");
  }

  return Array.from(links).sort((a, b) => a.localeCompare(b));
}

export function extractExplicitTags(markdown) {
  const tags = [];
  const seen = new Set();
  const lines = String(markdown || "").split(/\r?\n/);

  for (const line of lines) {
    const normalizedLine = line
      .trim()
      .replace(/^[-*]\s+/, "")
      .replace(/\*\*|__/g, "");
    const lineMatch = normalizedLine.match(/^tags\s*::?\s*(.*)$/i);
    if (!lineMatch) continue;

    const wikiLinkPattern = /\[\[([^\]]+)\]\]/g;
    let linkMatch = wikiLinkPattern.exec(lineMatch[1] || "");

    while (linkMatch) {
      const target = String(linkMatch[1] || "")
        .split("|")[0]
        .split("#")[0]
        .replace(/\.md$/i, "")
        .trim();
      const key = target.toLowerCase();
      if (target && !seen.has(key)) {
        seen.add(key);
        tags.push(target);
      }
      linkMatch = wikiLinkPattern.exec(lineMatch[1] || "");
    }
  }

  return tags;
}

export function extractFirstExplicitTag(markdown) {
  return extractExplicitTags(markdown)[0] || null;
}

export function createNoteIndexRecord({
  filePath,
  markdown,
  isPublic = true,
  sourceSha = null,
}) {
  const { frontmatter, content, noteTypes, tags } = extractVaultNoteMetadata(markdown);
  const contentHash = crypto
    .createHash("sha256")
    .update(markdown || "")
    .digest("hex");
  const noteTitle =
    (typeof frontmatter.title === "string" && frontmatter.title.trim()) ||
    noteTitleFromPath(filePath);
  const shouldPublish =
    Boolean(isPublic) && detectSensitiveVaultContent(markdown).length === 0;

  return {
    note_id: noteIdFromPath(filePath),
    note_title: noteTitle,
    file_path: filePath,
    folder_path: folderPathFromFilePath(filePath),
    slug: noteSlugFromPath(filePath),
    markdown_content: markdown || "",
    wiki_links: Array.from(
      new Set([
        ...extractWikiLinks(content),
        ...noteTypes.map(normalizeWikiLinkTarget),
        ...tags.map(normalizeWikiLinkTarget),
      ].filter(Boolean)),
    ).sort((a, b) => a.localeCompare(b)),
    tags,
    first_tag: tags[0] || null,
    is_public: shouldPublish,
    content_hash: contentHash,
    source_sha: sourceSha || contentHash,
  };
}

export function estimateTokens(text) {
  if (!text) return 0;
  const wordCount = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.ceil(wordCount * 1.3);
}

function cleanupMarkdownForChunks(markdown) {
  return (markdown || "")
    .replace(/!\[\[[^\]]+\]\]/g, " ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/\r\n/g, "\n")
    .trim();
}

function splitIntoSections(markdown) {
  const lines = cleanupMarkdownForChunks(markdown).split("\n");
  const sections = [];
  let heading = "";
  let body = [];

  const flush = () => {
    const text = body.join("\n").trim();
    if (text) {
      sections.push({ heading, text });
    }
    body = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (headingMatch) {
      flush();
      heading = headingMatch[2].trim();
      continue;
    }
    body.push(line);
  }

  flush();
  return sections.length ? sections : [{ heading: "", text: cleanupMarkdownForChunks(markdown) }];
}

function splitLongParagraph(paragraph) {
  if (estimateTokens(paragraph) <= TOKEN_MAX) return [paragraph];

  const words = paragraph.split(/\s+/).filter(Boolean);
  const chunks = [];

  for (let start = 0; start < words.length; start += TOKEN_TARGET) {
    const end = Math.min(words.length, start + TOKEN_TARGET);
    chunks.push(words.slice(start, end).join(" "));
  }

  return chunks;
}

function takeOverlap(text) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= TOKEN_OVERLAP) return text;
  return words.slice(-TOKEN_OVERLAP).join(" ");
}

function pushChunk(chunks, chunk) {
  const text = chunk.text.trim();
  if (!text) return;

  const tokenCount = estimateTokens(text);
  if (tokenCount < TOKEN_MIN && chunks.length > 0) {
    chunks[chunks.length - 1].text = `${chunks[chunks.length - 1].text}\n\n${text}`;
    return;
  }

  if (tokenCount >= TOKEN_MIN || text.length >= 240) {
    chunks.push({ heading: chunk.heading, text });
  }
}

function chunkSection(section) {
  const paragraphs = section.text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .flatMap(splitLongParagraph);

  const chunks = [];
  let current = [];
  let currentTokens = 0;

  for (const paragraph of paragraphs) {
    const paragraphTokens = estimateTokens(paragraph);

    if (
      current.length > 0 &&
      currentTokens + paragraphTokens > TOKEN_TARGET &&
      currentTokens >= TOKEN_MIN
    ) {
      const text = current.join("\n\n");
      pushChunk(chunks, { heading: section.heading, text });
      const overlap = takeOverlap(text);
      current = overlap ? [overlap, paragraph] : [paragraph];
      currentTokens = estimateTokens(current.join("\n\n"));
      continue;
    }

    current.push(paragraph);
    currentTokens += paragraphTokens;
  }

  if (current.length > 0) {
    pushChunk(chunks, {
      heading: section.heading,
      text: current.join("\n\n"),
    });
  }

  return chunks;
}

export function buildEmbeddingInput({ title, heading, tags, chunkText }) {
  const tagLine = Array.isArray(tags) && tags.length ? tags.join(", ") : "None";
  return [
    `Title: ${title || "Untitled"}`,
    `Heading: ${heading || "None"}`,
    `Tags: ${tagLine}`,
    "",
    "Content:",
    chunkText || "",
  ].join("\n");
}

export function contentHashForChunk({ title, heading, tags, chunkText, embeddingModel }) {
  const input = JSON.stringify({
    embeddingModel,
    title,
    heading,
    tags,
    chunkText,
  });

  return crypto.createHash("sha256").update(input).digest("hex");
}

export function createChunksForNote({ filePath, markdown, isPublic = true, embeddingModel }) {
  const { frontmatter, content } = parseMarkdownNote(markdown);
  const title =
    (typeof frontmatter.title === "string" && frontmatter.title.trim()) ||
    noteTitleFromPath(filePath);
  const shouldPublish = Boolean(isPublic) && detectSensitiveVaultContent(markdown).length === 0;
  const tags = normalizeTags(
    frontmatter.tags,
    frontmatter.tag,
    extractInlineTags(content),
  );

  const sections = splitIntoSections(content);
  const rawChunks = sections.flatMap(chunkSection);
  if (rawChunks.length === 0) {
    const fallbackText = cleanupMarkdownForChunks(content) || title;
    rawChunks.push({
      heading: null,
      text: fallbackText,
    });
  }
  const folderPath = folderPathFromFilePath(filePath);

  return rawChunks.map((chunk, index) => {
    const embeddingInput = buildEmbeddingInput({
      title,
      heading: chunk.heading,
      tags,
      chunkText: chunk.text,
    });

    return {
      note_id: noteIdFromPath(filePath),
      note_title: title,
      file_path: filePath,
      folder_path: folderPath,
      heading: chunk.heading || null,
      chunk_index: index,
      chunk_text: chunk.text,
      frontmatter,
      tags,
      embedding_input: embeddingInput,
      embedding_model: embeddingModel || getVaultEmbeddingModel(),
      content_hash: contentHashForChunk({
        title,
        heading: chunk.heading,
        tags,
        chunkText: chunk.text,
        embeddingModel: embeddingModel || getVaultEmbeddingModel(),
      }),
      is_public: shouldPublish,
    };
  });
}
