-- Consolidate featured projects (formerly home_storytelling_cards) with clean
-- naming, working RLS for anon reads, section segregation, and explicit Home curation.
-- Also ensures Obsidian Vault and Moodboard exist as real DB rows in
-- lab_catalogue_entries so /lab no longer needs forced code-side re-injection.

begin;

-- 1. Rename home_storytelling_cards -> featured_projects
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'home_storytelling_cards'
  ) and not exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'featured_projects'
  ) then
    alter table public.home_storytelling_cards rename to featured_projects;
  end if;
end $$;

-- Rename card_id -> slug for cleaner naming
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'featured_projects' and column_name = 'card_id'
  ) then
    alter table public.featured_projects rename column card_id to slug;
  end if;
end $$;

-- 2. Add explicit section + Home curation flags
alter table public.featured_projects
  add column if not exists section text not null default 'work';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'featured_projects_section_check'
      and conrelid = 'public.featured_projects'::regclass
  ) then
    alter table public.featured_projects
      add constraint featured_projects_section_check
      check (section in ('work', 'research', 'lab'));
  end if;
end $$;

alter table public.featured_projects
  add column if not exists show_on_home boolean not null default false;

create index if not exists featured_projects_visible_order_idx
  on public.featured_projects (visible, section, sort_order);

create index if not exists featured_projects_home_order_idx
  on public.featured_projects (visible, show_on_home, sort_order);

-- 3. Replace old trigger/function naming
create or replace function public.set_featured_projects_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists home_storytelling_cards_updated_at on public.featured_projects;
drop trigger if exists featured_projects_updated_at on public.featured_projects;

create trigger featured_projects_updated_at
  before update on public.featured_projects
  for each row execute function public.set_featured_projects_updated_at();

-- 4. Fix RLS so anon visitors can read visible rows without touching public.profiles
create or replace function public.featured_projects_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

grant execute on function public.featured_projects_is_admin() to authenticated;

alter table public.featured_projects enable row level security;

drop policy if exists "Admin full access" on public.featured_projects;
drop policy if exists "Public read visible cards" on public.featured_projects;
drop policy if exists "Featured projects public read" on public.featured_projects;
drop policy if exists "Featured projects admin read" on public.featured_projects;
drop policy if exists "Featured projects admin insert" on public.featured_projects;
drop policy if exists "Featured projects admin update" on public.featured_projects;
drop policy if exists "Featured projects admin delete" on public.featured_projects;

create policy "Featured projects public read"
  on public.featured_projects
  for select
  using (visible = true);

create policy "Featured projects admin read"
  on public.featured_projects
  for select
  to authenticated
  using (public.featured_projects_is_admin());

create policy "Featured projects admin insert"
  on public.featured_projects
  for insert
  to authenticated
  with check (public.featured_projects_is_admin());

create policy "Featured projects admin update"
  on public.featured_projects
  for update
  to authenticated
  using (public.featured_projects_is_admin())
  with check (public.featured_projects_is_admin());

create policy "Featured projects admin delete"
  on public.featured_projects
  for delete
  to authenticated
  using (public.featured_projects_is_admin());

-- 5. Clean up rows: 3 Work projects on /work, 4 curated highlights on Home (/)
update public.featured_projects
set
  section = 'work',
  visible = true,
  show_on_home = true,
  outcome = '10,000+ visitors',
  sort_order = 1,
  updated_at = now()
where slug = 'into-the-flux';

update public.featured_projects
set
  section = 'work',
  visible = true,
  show_on_home = true,
  sort_order = 2,
  updated_at = now()
where slug = 'bfi';

update public.featured_projects
set
  section = 'work',
  visible = true,
  show_on_home = false,
  image_url = 'https://jwipqbjxpmgyevfzpjjx.supabase.co/storage/v1/object/public/misc/video-thumbnails/show-me-the-way-vh1-india.webp',
  sort_order = 3,
  updated_at = now()
where slug = 'show-me-the-way';

update public.featured_projects
set
  section = 'research',
  visible = true,
  show_on_home = true,
  sort_order = 4,
  updated_at = now()
where slug = 'rejection-reactivates-unresolved-grief';

update public.featured_projects
set
  section = 'lab',
  visible = true,
  show_on_home = true,
  href = '/lab/punctum/about',
  sort_order = 5,
  updated_at = now()
where slug = 'punctum';

-- Keep remaining non-Work entries safely in DB, hidden from /work and Home
update public.featured_projects
set
  section = 'lab',
  visible = false,
  show_on_home = false,
  href = '/lab/sequence-room/about',
  sort_order = 6,
  updated_at = now()
where slug = 'sequence-room';

update public.featured_projects
set
  slug = 'image-flick',
  title = 'Image Flick',
  section = 'lab',
  visible = false,
  show_on_home = false,
  href = '/lab/image-flick/about',
  sort_order = 7,
  updated_at = now()
where slug in ('gesture-control', 'image-flick');

update public.featured_projects
set
  section = 'lab',
  visible = false,
  show_on_home = false,
  href = '/obsidian-vault',
  sort_order = 8,
  updated_at = now()
where slug = 'obsidian-vault';

update public.featured_projects
set
  section = 'research',
  visible = false,
  show_on_home = false,
  sort_order = 9,
  updated_at = now()
where slug = 'cambridge-cultural-heritage-data-school';

update public.featured_projects
set
  section = 'research',
  visible = false,
  show_on_home = false,
  sort_order = 10,
  updated_at = now()
where slug = 'do-ghosts-feel-jealous';

-- 6. Allow internal destination paths (such as /obsidian-vault) and seed missing
-- Lab entries as real DB rows so /lab is 100% admin-controlled
alter table public.lab_catalogue_entries
  drop constraint if exists lab_catalogue_destination_is_experiment;

alter table public.lab_catalogue_entries
  drop constraint if exists lab_catalogue_destination_is_internal;

alter table public.lab_catalogue_entries
  add constraint lab_catalogue_destination_is_internal
  check (destination_path ~ '^/[A-Za-z0-9][A-Za-z0-9/_-]*$');

update public.lab_catalogue_entries
set sort_order = 6
where entry_key = 'obsidian-tags-interactive-explorer' and sort_order = 5;

insert into public.lab_catalogue_entries (
  entry_key,
  title,
  description,
  discipline,
  role,
  outcome,
  status_label,
  year_label,
  destination_path,
  destination_label,
  thumbnail_url,
  video_url,
  thumbnail_alt,
  surface,
  card_variant,
  preview_heading,
  preview_cta,
  sort_order,
  visible
)
values (
  'obsidian-vault',
  'Obsidian Vault',
  'A public, interactive interface for my local Obsidian vault, synced through GitHub with tag filtering, SEO-friendly shareable notes, and an AI-powered RAG pipeline for semantic search across my knowledge base.',
  'Knowledge systems · Creative technology',
  'Information Architecture · RAG Pipeline',
  'Living synced digital garden',
  'Live system',
  '2026',
  '/obsidian-vault',
  'Open experiment',
  'https://assets.abodid.com/videos/landing-page/obsidian-vault-notes-thumbnail.mp4',
  'https://assets.abodid.com/videos/landing-page/obsidian-vault-notes-thumbnail.mp4',
  'Obsidian Vault notes and knowledge system preview',
  'yellow',
  'media',
  null,
  null,
  5,
  true
)
on conflict (entry_key) do nothing;

insert into public.lab_catalogue_entries (
  entry_key,
  title,
  description,
  discipline,
  role,
  outcome,
  status_label,
  year_label,
  destination_path,
  destination_label,
  thumbnail_url,
  video_url,
  thumbnail_alt,
  surface,
  card_variant,
  preview_heading,
  preview_cta,
  sort_order,
  visible
)
values (
  'moodboard',
  'Moodboard',
  'A lightweight browser tool that lets me collect images from anywhere on the web and build a live, organised moodboard in seconds.',
  'Creative tooling · Visual research',
  'Product Design · UX · Creative Coding',
  'Browser extension + live moodboard workflow',
  'Live system',
  '2026',
  '/lab/moodboard',
  'Open moodboard',
  '/images/lab/moodboard-capture-pipeline.webp',
  null,
  'Live Mood Board interface showing the search bar, color spectrum slider, masonry grid of visual references, and the lightbox viewer with extracted color swatches',
  'pink',
  'media',
  null,
  null,
  8,
  true
)
on conflict (entry_key) do nothing;

notify pgrst, 'reload schema';

commit;
