import { createEmptyDraft, normalizeTaxonomyTerm, validateBlock, normalizePortfolioHref } from "../portfolio/schema.js";
import { convertMarkdownToBlocks } from "./blocks.js";

export const blogTaxonomyGroups = [
  { groupType: "category", label: "Categories", placeholder: "e.g. Journal, Photography…" },
  { groupType: "theme", label: "Tags", placeholder: "Add a tag and press Enter" },
];
const asArray = (value) => Array.isArray(value) ? value : value ? [value] : [];

export function blogRowToDraft(row) {
  const blocks = Array.isArray(row.blocks) && row.blocks.length ? row.blocks : convertMarkdownToBlocks(row.content || "");
  const publishedDate = row.published_at ? new Date(row.published_at) : null;
  return {
    ...createEmptyDraft(row.title || "Untitled post"),
    yearStart: publishedDate && !Number.isNaN(publishedDate.getTime()) ? publishedDate.getFullYear() : null,
    oneLineDescription: row.excerpt || "",
    coverUrl: row.cover_image || "",
    coverAlt: row.title || "",
    metaDescription: row.meta_description || "",
    taxonomies: [
      ...asArray(row.category).filter((value) => value !== "archived").map((value) => normalizeTaxonomyTerm(value, "category")),
      ...asArray(row.tags).map((value) => normalizeTaxonomyTerm(value, "theme")),
    ].filter(Boolean),
    ...row.editor_settings,
    id: row.id,
    lockVersion: 0,
    blocks: blocks.map((block, index) => {
      const type = block.blockType || block.type || "body_text";
      const content = block.content && typeof block.content === "object" ? block.content : { text: String(block.content || block.text || "") };
      // The shared column editor uses element sequences; retain both legacy
      // text columns when opening old blog content.
      const columns = type === "two_columns" && !Array.isArray(content.columns)
        ? { columns: [content.leftText || "", content.rightText || ""].map((text, column) => ({
          id: `column-${column}`, items: [{ id: `text-${column}`, type: "text", text }],
        })) } : {};
      return { ...block, id: block.id || `blog-${row.id}-${index}`, blockType: type, content: { ...content, ...columns }, settings: block.settings || {}, visible: block.visible !== false };
    }),
    blog: { publishedAt: row.published_at || "" },
  };
}

export function toPublicBlogPost(draft = {}) {
  return {
    id: draft.id,
    title: draft.title || "",
    excerpt: draft.oneLineDescription || "",
    cover_image: draft.coverUrl || "",
    cover_alt: draft.coverAlt || "",
    cover_media: draft.coverMedia || null,
    meta_description: draft.metaDescription || "",
    seo_title: draft.seoTitle || "",
    social_image: draft.socialImageUrl || "",
    search_visible: draft.searchVisible !== false,
    published_at: draft.blog?.publishedAt || "",
    category: (draft.taxonomies || []).filter((term) => term.groupType === "category").map((term) => term.label),
    tags: (draft.taxonomies || []).filter((term) => term.groupType === "theme").map((term) => term.label),
    blocks: (draft.blocks || []).filter((block) => block.visible !== false),
  };
}

export function validateBlogDraft(draft) {
  const errors = [];
  if (!draft?.title?.trim()) errors.push("Post title is required");
  if (draft?.coverUrl && !normalizePortfolioHref(draft.coverUrl)) errors.push("Cover URL is invalid");
  if (draft?.blog?.publishedAt && Number.isNaN(new Date(draft.blog.publishedAt).getTime())) errors.push("Publication date is invalid");
  const blocks = (draft?.blocks || []).filter((block) => block.visible !== false);
  if (!blocks.length) errors.push("Add article content before publishing");
  blocks.forEach((block, index) => validateBlock(block).forEach((error) => errors.push(`Block ${index + 1}: ${error}`)));
  return errors;
}

export function localDateTime(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
