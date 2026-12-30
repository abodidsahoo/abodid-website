# Blog Studio

Blog uses the same post list, quick inspector, Story editor, block controls, media picker, responsive previews and Details & SEO layout as Portfolio and Research. The shared UI lives in `src/components/portfolio/admin/`; `projectStudio.js` supplies the Portfolio defaults. Blog supplies its own routes, persistence, validation, public projection and publishing fields through `src/components/blog/admin/blogStudio.js`, while keeping its dedicated essay layout in `BlogArticle.jsx` and `BlogBlockRenderer.jsx`.

- Post list: `/admin/dashboard?section=blog`
- Full editor: `/admin/blog/:slug` (UUIDs also resolve)
- Public article: `/blog/:slug`
- Preview route: `/admin/blog/preview`
- Existing dashboard `?section=blog&post=:id` and `/admin/editor?table=blog&id=:id` bookmarks forward to the full editor.

## Storage and publication

The existing `blog` rows remain the published source of truth. Existing articles, story blocks, Markdown `content`, categories, tags and media are retained without a data rewrite. When opening a legacy post without `blocks`, `src/lib/blog/studioModel.js` converts `content` into editable blocks via `convertMarkdownToBlocks()` and migrates legacy two-column `{ leftText, rightText }` blocks into ordered `columns[].items`. `editor_settings` stores the last published SEO and extended editor fields. Public rendering and draft previews share `toPublicBlogPost()`.

Unpublished documents live in the separate, admin-only `blog_project_drafts` table. Saving never changes the public row or `/blog` index. Optimistic version checks reject stale saves and publications (`BLOG_CONFLICT`). Publishing copies the saved document to `blog` (compiling visible blocks back to Markdown in `content` via `compileBlocksToMarkdown()`), records the preceding public row in `blog_project_backups`, and updates `published_at` (preserving existing dates unless edited; future dates schedule publication).

Blog keeps its own `category` and `theme` taxonomies, `excerpt`, `meta_description`, `archived` flag, and publication timestamp. Archive and Move to draft unpublish immediately; restoring to draft removes any legacy `archived` category label. Public catalogue cache tag `catalogue-blog` (and `catalogue-home`) is invalidated after public mutations. Manual ordering applies to the complete post set so filtered views cannot overwrite another subset's order.

New uploads use the shared media catalogue in a stable `photos/originals/blog-<post UUID>` folder without assigning a Portfolio foreign key.

## Verification

- `npm run test:portfolio` runs `tests/portfolio/blog-studio.test.mjs` covering legacy Markdown migration, two-column conversion, Markdown compilation, validation, preview projection, and date helpers.
- `npx vitest run tests/blog tests/affiliate` runs `tests/blog/studio.test.jsx` covering `BlogBlockRenderer`, `BlogArticle` (including spacer height, highlight title, two-column gap, image credits, hidden-block fallback guard, and affiliate disclosures), and `BlogFilter`.
- `npm run check:typography` verifies shared typography roles across `BlogArticle.jsx`, `BlogBlockRenderer.jsx`, `blog-post.css`, `blog-blocks.css`, and the shared studio.
- `supabase/tests/blog_post_studio.sql` exercises draft isolation, stale writes, publish backups, slug renames, archive/restore, full-set ordering, and RLS access under admin, non-admin, and anonymous roles (all rolled back).
