import test from "node:test";
import assert from "node:assert/strict";
import { compileBlocksToMarkdown, convertMarkdownToBlocks } from "../../src/lib/blog/blocks.js";
import { blogRowToDraft, localDateTime, toPublicBlogPost, validateBlogDraft } from "../../src/lib/blog/studioModel.js";

const legacyRow = {
  id: "blog-id",
  title: "Notes from the darkroom",
  excerpt: "An essay on waiting for the image to emerge.",
  slug: "notes-from-the-darkroom",
  published_at: "2026-04-12T10:30:00Z",
  cover_image: "/darkroom.jpg",
  meta_description: "Darkroom essay meta description",
  category: ["Journal", "archived"],
  tags: ["Photography", "Process"],
  content: "## First contact\n\n> Patience changes what you notice.\n\n![Tray](/tray.jpg)\n\nA closing paragraph.",
  blocks: [],
};

test("opening a legacy markdown blog post converts content and retains taxonomy and metadata", () => {
  const original = structuredClone(legacyRow);
  const draft = blogRowToDraft(legacyRow);
  assert.deepEqual(legacyRow, original);
  assert.equal(draft.title, legacyRow.title);
  assert.equal(draft.oneLineDescription, legacyRow.excerpt);
  assert.equal(draft.metaDescription, legacyRow.meta_description);
  assert.equal(draft.yearStart, 2026);
  assert.deepEqual(draft.taxonomies.filter((term) => term.groupType === "category").map((term) => term.label), ["Journal"]);
  assert.deepEqual(draft.taxonomies.filter((term) => term.groupType === "theme").map((term) => term.label), ["Photography", "Process"]);
  assert.equal(draft.blog.publishedAt, "2026-04-12T10:30:00Z");
  assert.deepEqual(draft.blocks.map((block) => block.blockType), ["heading", "quotation", "single_image", "body_text"]);
  assert.deepEqual(validateBlogDraft(draft), []);
});

test("invalid publication dates do not produce NaN years or pass validation", () => {
  const draft = blogRowToDraft({ ...legacyRow, published_at: "not-a-date" });
  assert.equal(draft.yearStart, null);
  const errors = validateBlogDraft(draft);
  assert.ok(errors.some((error) => error.includes("Publication date is invalid")));
});

test("legacy two-column blog blocks migrate to ordered column items", () => {
  const draft = blogRowToDraft({
    ...legacyRow,
    blocks: [{ id: "cols", blockType: "two_columns", content: { leftText: "Left note", rightText: "Right note" } }],
  });
  assert.equal(draft.blocks[0].content.columns.length, 2);
  assert.equal(draft.blocks[0].content.columns[0].items[0].text, "Left note");
  assert.equal(draft.blocks[0].content.columns[1].items[0].text, "Right note");
});

test("compileBlocksToMarkdown preserves new shared block formats and skips hidden blocks", () => {
  const markdown = compileBlocksToMarkdown([
    { blockType: "heading", content: { text: "Process", level: 2 } },
    { blockType: "body_text", visible: false, content: { text: "Secret draft line" } },
    { blockType: "highlight", content: { title: "Key idea", text: "Slow down to see." } },
    {
      blockType: "two_columns",
      content: {
        columns: [
          { items: [{ type: "heading", text: "Left" }, { type: "text", text: "Alpha" }] },
          { items: [{ type: "button", label: "Read more", url: "https://example.com" }] },
        ],
      },
    },
    { blockType: "media_text", content: { media: { url: "/frame.jpg", alt: "Frame" }, text: "Paired copy" } },
    { blockType: "image_grid", content: { media: [{ url: "/a.jpg", alt: "One" }, { url: "/b.jpg", alt: "Two" }] } },
    { blockType: "outcome", content: { heading: "Result", text: "Published print." } },
    { blockType: "testimonial", content: { quote: "Stay with it.", name: "Ada", role: "Editor" } },
    { blockType: "collaborator", content: { name: "Sam", role: "Printer", url: "https://example.com/sam" } },
    { blockType: "external_link", content: { label: "Archive", url: "https://example.com/archive" } },
  ]);
  assert.match(markdown, /## Process/);
  assert.doesNotMatch(markdown, /Secret draft line/);
  assert.match(markdown, /\*\*Key idea\*\*/);
  assert.match(markdown, /### Left/);
  assert.match(markdown, /Alpha/);
  assert.match(markdown, /\[Read more\]\(https:\/\/example\.com\)/);
  assert.match(markdown, /!\[Frame\]\(\/frame\.jpg\)/);
  assert.match(markdown, /Paired copy/);
  assert.match(markdown, /!\[One\]\(\/a\.jpg\)/);
  assert.match(markdown, /!\[Two\]\(\/b\.jpg\)/);
  assert.match(markdown, /### Result/);
  assert.match(markdown, /Stay with it\./);
  assert.match(markdown, /\[Sam\]\(https:\/\/example\.com\/sam\) — Printer/);
  assert.match(markdown, /\[Archive\]\(https:\/\/example\.com\/archive\)/);
});

test("convertMarkdownToBlocks preserves headings, quotes, images, dividers, and paragraphs", () => {
  const blocks = convertMarkdownToBlocks("# Title\n\n---\n\n> Quoted\n\nParagraph text");
  assert.deepEqual(blocks.map((block) => block.blockType), ["heading", "divider", "quotation", "body_text"]);
  assert.equal(blocks[0].content.level, 2);
});

test("blog preview projection retains SEO settings and omits hidden blocks and private fields", () => {
  const draft = blogRowToDraft({
    ...legacyRow,
    blocks: [
      { id: "visible", blockType: "body_text", content: { text: "Public writing" } },
      { id: "hidden", blockType: "body_text", visible: false, content: { text: "Private note" } },
    ],
    editor_settings: {
      seoTitle: "Blog SEO title",
      socialImageUrl: "/og.jpg",
      coverAlt: "Warm red darkroom light",
      searchVisible: false,
    },
  });
  draft.lockVersion = 4;
  const projected = toPublicBlogPost(draft);
  assert.equal(projected.seo_title, "Blog SEO title");
  assert.equal(projected.social_image, "/og.jpg");
  assert.equal(projected.cover_alt, "Warm red darkroom light");
  assert.equal(projected.search_visible, false);
  assert.equal(projected.blocks.length, 1);
  assert.equal(projected.blocks[0].id, "visible");
  assert.equal("lockVersion" in projected, false);
  assert.equal("blog" in projected, false);
});

test("validateBlogDraft requires visible content and valid URLs", () => {
  const hiddenOnly = blogRowToDraft({
    ...legacyRow,
    blocks: [{ id: "h", blockType: "body_text", visible: false, content: { text: "Hidden" } }],
  });
  assert.deepEqual(validateBlogDraft(hiddenOnly), ["Add article content before publishing"]);
  assert.equal(localDateTime(""), "");
  assert.equal(localDateTime("invalid"), "");
  assert.match(localDateTime("2026-04-12T10:30:00Z"), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
});
