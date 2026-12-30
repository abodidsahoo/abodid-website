# Research Studio

Research uses the same project list, quick inspector, Story editor, block controls, media picker, responsive previews and Details & SEO layout as Portfolio. The shared UI lives in `src/components/portfolio/admin/`; `projectStudio.js` supplies the Portfolio defaults. Research supplies its own routes, persistence, validation, public projection and additional publishing fields through `src/components/research/admin/researchStudio.js`.

- Project list: `/admin/dashboard?section=research`
- Full editor: `/admin/research/:slug` (UUIDs also resolve)
- Public project: `/research/:slug`
- Existing dashboard `?section=research&project=:id` bookmarks forward to the full editor.

## Storage and publication

The existing `research` rows remain the published source of truth. Existing projects, story blocks, manual research tags, placement and media are retained without a data rewrite. `editor_settings` stores the last published layout, SEO and extended project fields. Public project rendering and draft previews use the same projection in `src/lib/research/studioModel.js`.

Unpublished documents live in the separate, admin-only `research_project_drafts` table. Saving does not change the public row or homepage. Optimistic version checks reject stale saves and publications. Publishing copies the saved document to the existing research columns and `editor_settings`, records the preceding public row in `research_project_backups`, and synchronizes homepage metadata in one database transaction.

Research keeps its own genre, role, theme tags, outcome, card colour, experiment URL and listing/homepage placement. Placement changes take effect on Publish. Archive and Move to draft remove the homepage item immediately; restoration returns a private draft. Slug changes update the research homepage link in the same transaction. Public catalogue caches are invalidated after public mutations. Manual ordering applies to the complete project set, so filtered views cannot overwrite another subset's order.

New uploads use the shared media catalogue in a stable `photos/originals/research-<project UUID>` folder. They do not acquire a Portfolio project foreign key. Existing media URLs are retained.

## Verification

`npm run test:portfolio` covers legacy research mapping, preservation, publication settings and public preview behavior. `npm run check:typography` covers the shared studio and research components. `supabase/tests/research_project_studio.sql` exercises actual draft isolation, stale writes, publishing, homepage synchronization, renaming, archive/restore, ordering and draft access under admin, non-admin and anonymous roles. It rolls back all fixtures and changes.
