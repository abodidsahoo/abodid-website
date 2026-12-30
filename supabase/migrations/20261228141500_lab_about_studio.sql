begin;

-- Store published About-page story blocks and editor settings on lab_catalogue_entries
-- without altering existing live experiment cards or destination_path routes.
alter table public.lab_catalogue_entries
  add column if not exists blocks jsonb not null default '[]'::jsonb
    check (jsonb_typeof(blocks) = 'array'),
  add column if not exists editor_settings jsonb not null default '{}'::jsonb
    check (jsonb_typeof(editor_settings) = 'object'),
  add column if not exists about_published boolean not null default false,
  add column if not exists about_updated_at timestamptz;

-- Keep unpublished About-page edits and card drafts out of the publicly readable table.
create table if not exists public.lab_about_drafts (
  project_id uuid primary key references public.lab_catalogue_entries(id) on delete cascade,
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  lock_version integer not null default 1 check (lock_version > 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.lab_about_backups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.lab_catalogue_entries(id) on delete cascade,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists lab_about_backups_project_idx
  on public.lab_about_backups(project_id, created_at desc);

alter table public.lab_about_drafts enable row level security;
alter table public.lab_about_backups enable row level security;

revoke all on public.lab_about_drafts, public.lab_about_backups from anon, authenticated;
grant select, insert, update on public.lab_about_drafts to authenticated;
grant select, insert on public.lab_about_backups to authenticated;

drop policy if exists lab_about_drafts_admin on public.lab_about_drafts;
create policy lab_about_drafts_admin on public.lab_about_drafts for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists lab_about_backups_admin_read on public.lab_about_backups;
create policy lab_about_backups_admin_read on public.lab_about_backups for select to authenticated
  using ((select public.is_admin()));

drop policy if exists lab_about_backups_admin_insert on public.lab_about_backups;
create policy lab_about_backups_admin_insert on public.lab_about_backups for insert to authenticated
  with check ((select public.is_admin()));

create or replace function public.lab_save_editor_draft(
  p_project_id uuid,
  p_expected_version integer,
  p_document jsonb
)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  current_version integer;
  next_version integer;
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  if jsonb_typeof(p_document) is distinct from 'object' then raise exception 'Invalid lab document'; end if;
  perform 1 from public.lab_catalogue_entries where id = p_project_id for update;
  if not found then raise exception 'LAB_ENTRY_NOT_FOUND'; end if;
  select lock_version into current_version from public.lab_about_drafts where project_id = p_project_id;
  if p_expected_version is null or coalesce(current_version, 0) <> p_expected_version then
    raise exception 'LAB_CONFLICT';
  end if;
  next_version := coalesce(current_version, 0) + 1;
  insert into public.lab_about_drafts(project_id, document, lock_version)
  values (p_project_id, p_document - 'lockVersion', next_version)
  on conflict (project_id) do update
    set document = excluded.document,
        lock_version = excluded.lock_version,
        updated_at = now();
  return next_version;
end;
$$;

create or replace function public.lab_publish_editor_draft(
  p_project_id uuid,
  p_expected_version integer
)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  d jsonb;
  version integer;
  previous public.lab_catalogue_entries%rowtype;
  v_dest text;
  v_surface text;
  v_variant text;
  v_discipline text;
  v_role text;
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  select * into strict previous from public.lab_catalogue_entries where id = p_project_id for update;
  select document, lock_version into d, version from public.lab_about_drafts where project_id = p_project_id;
  if p_expected_version is null or version is null or version <> p_expected_version then
    raise exception 'LAB_CONFLICT';
  end if;

  v_dest := trim(coalesce(d #>> '{lab,destinationPath}', previous.destination_path, ''));
  if coalesce(trim(d->>'title'), '') = '' then
    raise exception 'Experiment title is required';
  end if;
  if coalesce(trim(d->>'oneLineDescription'), '') = '' then
    raise exception 'Card description is required';
  end if;
  if v_dest !~ '^/[A-Za-z0-9][A-Za-z0-9/_-]*$' then
    raise exception 'Destination must be a safe internal route beginning with /';
  end if;

  v_surface := coalesce(d #>> '{lab,surface}', previous.surface, 'cream');
  if v_surface not in ('pink', 'blue', 'yellow', 'cream', 'lime') then
    v_surface := 'cream';
  end if;

  v_variant := coalesce(d #>> '{lab,cardVariant}', previous.card_variant, 'media');
  if v_variant not in ('media', 'vault-tags') then
    v_variant := 'media';
  end if;

  select string_agg(t->>'label', ' · ') into v_discipline
  from jsonb_array_elements(coalesce(d->'taxonomies', '[]'::jsonb)) t
  where t->>'groupType' in ('discipline', 'genre');

  select string_agg(t->>'label', ' · ') into v_role
  from jsonb_array_elements(coalesce(d->'taxonomies', '[]'::jsonb)) t
  where t->>'groupType' = 'role';

  insert into public.lab_about_backups(project_id, snapshot)
  values (p_project_id, to_jsonb(previous));

  update public.lab_catalogue_entries set
    title = trim(d->>'title'),
    description = trim(d->>'oneLineDescription'),
    discipline = coalesce(nullif(v_discipline, ''), discipline),
    role = coalesce(nullif(v_role, ''), role),
    outcome = coalesce(nullif(trim(d->>'outcomeText'), ''), outcome),
    status_label = coalesce(nullif(trim(d #>> '{lab,statusLabel}'), ''), status_label, 'Live'),
    year_label = coalesce(nullif(trim(d->>'yearStart'), ''), year_label),
    destination_path = v_dest,
    destination_label = coalesce(nullif(trim(d #>> '{lab,destinationLabel}'), ''), destination_label, 'Open experiment'),
    thumbnail_url = coalesce(d->>'coverUrl', thumbnail_url),
    video_url = case
      when coalesce(d->>'coverUrl', '') ~* '\.(mp4|webm|ogg|mov)([?#]|$)' then d->>'coverUrl'
      else nullif(trim(d #>> '{lab,videoUrl}'), '')
    end,
    thumbnail_alt = coalesce(d->>'coverAlt', thumbnail_alt),
    surface = v_surface,
    card_variant = v_variant,
    preview_heading = nullif(trim(d #>> '{lab,previewHeading}'), ''),
    preview_cta = nullif(trim(d #>> '{lab,previewCta}'), ''),
    visible = coalesce((d #>> '{lab,visible}')::boolean, visible),
    blocks = coalesce(d->'blocks', '[]'::jsonb),
    about_published = true,
    about_updated_at = now(),
    editor_settings = d - array['blocks', 'legacyMarkdown', 'lockVersion', 'id']::text[],
    updated_at = now()
  where id = p_project_id;
end;
$$;

create or replace function public.lab_update_editor_identity(
  p_project_id uuid,
  p_slug text default null,
  p_status text default null
)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  perform 1 from public.lab_catalogue_entries where id = p_project_id for update;
  if not found then raise exception 'LAB_ENTRY_NOT_FOUND'; end if;
  if p_slug is not null and p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'Invalid About page key';
  end if;
  if p_status is not null and p_status not in ('draft', 'archived') then
    raise exception 'Use Publish to publish the About page';
  end if;
  -- Renaming entry_key only changes the About page key; destination_path (the live experiment route) is untouched.
  update public.lab_catalogue_entries set
    entry_key = coalesce(p_slug, entry_key),
    about_published = case when p_status is not null then false else about_published end,
    visible = case when p_status = 'archived' then false when p_status = 'draft' then true else visible end,
    updated_at = now()
  where id = p_project_id;
end;
$$;

revoke all on function public.lab_save_editor_draft(uuid, integer, jsonb),
  public.lab_publish_editor_draft(uuid, integer),
  public.lab_update_editor_identity(uuid, text, text) from public, anon;
grant execute on function public.lab_save_editor_draft(uuid, integer, jsonb),
  public.lab_publish_editor_draft(uuid, integer),
  public.lab_update_editor_identity(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';
commit;
