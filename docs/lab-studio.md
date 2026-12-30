# Lab Studio (About Pages)

Lab Experiments uses the same list view, quick inspector, Story editor, block controls, media picker, responsive preview, and Details & SEO layout as Portfolio, Research, and Blog.

Clicking a card on `/lab` continues to open the **live experiment route** (`destination_path`) directly. Lab Studio edits the experiment’s **About page** (`/lab/<entry_key>/about`) and its catalogue card metadata — not the interactive experiment app itself. Both the quick inspector and the full editor display an upfront `LabAboutNotice` banner stating which `/about` URL is being edited alongside a link to open the live experiment.

- List view: `/admin/dashboard?section=lab_experiments`
- Full editor: `/admin/lab/:entry_key` (UUIDs also resolve)
- Public About page: `/lab/:entry_key/about` (rendered via `LabAboutPage.astro` and `PortfolioProjectRenderer.jsx`)
- Live experiment card destination: `destination_path` on `lab_catalogue_entries` (kept independent of `entry_key`)

## Storage and publication

Existing `lab_catalogue_entries` rows continue to power `/lab`. The migration `supabase/migrations/20261228141500_lab_about_studio.sql` adds `blocks`, `editor_settings`, `about_published`, and `about_updated_at`, plus admin-only `lab_about_drafts` and `lab_about_backups` tables.

- Saving a draft updates only `lab_about_drafts` with optimistic locking (`LAB_CONFLICT`) and never modifies `/lab` or live About pages.
- Publishing copies the saved document to `lab_catalogue_entries`, sets `about_published = true`, records the previous row in `lab_about_backups`, and revalidates `catalogue-lab` and `catalogue-home`.
- Renaming **About page key** (`entry_key`) never changes `destination_path`, keeping the live experiment URL intact.
- Manual ordering reuses `lab_catalogue_reorder(uuid[])` across the complete entry set.
- Media uploads go to `photos/originals/lab-<entry UUID>` without assigning a Portfolio foreign key.

## Existing bespoke About pages

Dynamic `/lab/[slug]/about.astro` handles all new and un-overridden experiments. The five existing static About routes (`punctum`, `image-flick`, `sequence-room`, `moodboard`, `art-in-every-corner`) check `getPublishedLabAbout(slug)` first: once you publish an About page in Lab Studio, it serves the shared story-block layout; until then, each keeps its existing bespoke page or redirect untouched.

## Verification

- `npm run test:portfolio` includes `tests/portfolio/lab-studio.test.mjs`.
- `npm run check:typography` covers `LabExperimentsManager.jsx`, `LabEditor.jsx`, `LabDetailsFields.jsx`, and `LabAboutNotice.jsx`.
- `supabase/tests/lab_about_studio.sql` tests draft isolation, `LAB_CONFLICT`, publish backups, `entry_key` vs `destination_path` separation, hide/restore, and admin/non-admin/anon RLS (rolled back).
