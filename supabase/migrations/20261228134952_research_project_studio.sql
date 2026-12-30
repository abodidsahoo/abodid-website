begin;

-- Public settings contain only the last explicitly published document.
alter table public.research add column if not exists editor_settings jsonb not null default '{}'::jsonb
  check (jsonb_typeof(editor_settings) = 'object');

-- Keep unpublished writing out of the publicly readable research table.
create table public.research_project_drafts (
  project_id uuid primary key references public.research(id) on delete cascade,
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  lock_version integer not null default 1 check (lock_version > 0),
  updated_at timestamptz not null default now()
);
create table public.research_project_backups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research(id) on delete cascade,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index research_project_backups_project_idx on public.research_project_backups(project_id, created_at desc);

alter table public.research_project_drafts enable row level security;
alter table public.research_project_backups enable row level security;
revoke all on public.research_project_drafts, public.research_project_backups from anon, authenticated;
grant select, insert, update on public.research_project_drafts to authenticated;
grant select, insert on public.research_project_backups to authenticated;
create policy research_drafts_admin on public.research_project_drafts for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy research_backups_admin_read on public.research_project_backups for select to authenticated
  using ((select public.is_admin()));
create policy research_backups_admin_insert on public.research_project_backups for insert to authenticated
  with check ((select public.is_admin()));

create function public.research_save_editor_draft(p_project_id uuid, p_expected_version integer, p_document jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare current_version integer; next_version integer;
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  if jsonb_typeof(p_document) is distinct from 'object' then raise exception 'Invalid research document'; end if;
  perform 1 from public.research where id = p_project_id for update;
  if not found then raise exception 'RESEARCH_PROJECT_NOT_FOUND'; end if;
  select lock_version into current_version from public.research_project_drafts where project_id = p_project_id;
  if p_expected_version is null or coalesce(current_version, 0) <> p_expected_version then raise exception 'RESEARCH_CONFLICT'; end if;
  next_version := coalesce(current_version, 0) + 1;
  insert into public.research_project_drafts(project_id, document, lock_version)
  values (p_project_id, p_document - 'lockVersion', next_version)
  on conflict (project_id) do update set document = excluded.document, lock_version = excluded.lock_version, updated_at = now();
  return next_version;
end;
$$;

-- Called within the same transaction as publish, archive, unpublish, or rename.
create function public.research_sync_home(p_project_id uuid, p_old_slug text default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare r public.research%rowtype; show_home boolean;
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  select * into strict r from public.research where id = p_project_id;
  show_home := coalesce((r.editor_settings #>> '{research,showOnHome}')::boolean, false) and r.published and r.visible;
  if p_old_slug is not null and p_old_slug <> r.slug then
    update public.featured_projects set visible = false, show_on_home = false, updated_at = now()
      where section = 'research' and slug = p_old_slug;
  end if;
  if show_home then
    if exists (select 1 from public.featured_projects where slug = r.slug and section <> 'research') then
      raise exception 'This slug is already used by a homepage project in another section';
    end if;
    insert into public.featured_projects(slug, section, title, category, summary, role, outcome, href, alt, image_url, accent, themes, visible, show_on_home)
    values(r.slug, 'research', r.title, r.genre, coalesce(r.description,''), coalesce(r.role,''), coalesce(r.outcome,''), '/research/' || r.slug,
      coalesce(nullif(r.editor_settings->>'coverAlt',''),r.title || ' project cover'), r.cover_image, r.accent, coalesce(r.tags,'{}'), true, true)
    on conflict (slug) do update set title=excluded.title, category=excluded.category, summary=excluded.summary, role=excluded.role,
      outcome=excluded.outcome, href=excluded.href, alt=excluded.alt, image_url=excluded.image_url, accent=excluded.accent,
      themes=excluded.themes, visible=true, show_on_home=true, updated_at=now();
  else
    update public.featured_projects set visible=false, show_on_home=false, updated_at=now() where section='research' and slug=r.slug;
  end if;
end;
$$;

create function public.research_publish_editor_draft(p_project_id uuid, p_expected_version integer)
returns void language plpgsql security invoker set search_path = '' as $$
declare d jsonb; version integer; previous public.research%rowtype;
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  select * into strict previous from public.research where id = p_project_id for update;
  select document, lock_version into d, version from public.research_project_drafts where project_id = p_project_id;
  if p_expected_version is null or version is null or version <> p_expected_version then raise exception 'RESEARCH_CONFLICT'; end if;
  if coalesce(trim(d->>'title'),'')='' or coalesce(trim(d->>'oneLineDescription'),'')='' or coalesce(trim(d->>'coverUrl'),'')='' then
    raise exception 'Title, description and cover are required';
  end if;
  insert into public.research_project_backups(project_id,snapshot) values(p_project_id,to_jsonb(previous));
  update public.research set
    title=trim(d->>'title'), description=d->>'oneLineDescription', cover_image=d->>'coverUrl',
    blocks=coalesce(d->'blocks','[]'), content=coalesce(d->>'legacyMarkdown',''),
    genre=coalesce((select string_agg(t->>'label',' · ') from jsonb_array_elements(d->'taxonomies') t where t->>'groupType' in ('genre','project_type')),''),
    role=coalesce((select string_agg(t->>'label',' · ') from jsonb_array_elements(d->'taxonomies') t where t->>'groupType'='role'),''),
    tags=array(select t->>'label' from jsonb_array_elements(d->'taxonomies') t where t->>'groupType'='theme'),
    outcome=coalesce(d->>'outcomeText',''),
    experiment_url=nullif(d #>> '{research,experimentUrl}',''), accent=coalesce(d #>> '{research,accent}','lime'),
    featured=coalesce((d #>> '{research,featured}')::boolean,false), visible=true, published=true,
    editor_settings=d - array['blocks','legacyMarkdown','lockVersion','id']::text[], updated_at=now()
  where id=p_project_id;
  perform public.research_sync_home(p_project_id);
end;
$$;

create function public.research_update_editor_identity(p_project_id uuid, p_slug text default null, p_status text default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare old_slug text;
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  select slug into strict old_slug from public.research where id=p_project_id for update;
  if p_slug is not null and p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Invalid URL slug'; end if;
  if p_status is not null and p_status not in ('draft','archived') then raise exception 'Use Publish to make a project public'; end if;
  update public.research set slug=coalesce(p_slug,slug),
    published=case when p_status is not null then false else published end,
    visible=case when p_status='archived' then false when p_status='draft' then true else visible end
    where id=p_project_id;
  perform public.research_sync_home(p_project_id,old_slug);
end;
$$;

create function public.research_reorder_projects(p_project_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  if cardinality(p_project_ids) <> (select count(*) from public.research)
    or cardinality(p_project_ids) <> (select count(distinct id) from unnest(p_project_ids) id)
    or exists(select 1 from unnest(p_project_ids) id where not exists(select 1 from public.research r where r.id=id)) then
    raise exception 'Reload projects before reordering';
  end if;
  update public.research r set sort_order=s.position-1
    from unnest(p_project_ids) with ordinality s(id,position) where r.id=s.id;
end;
$$;

revoke all on function public.research_save_editor_draft(uuid,integer,jsonb), public.research_publish_editor_draft(uuid,integer),
  public.research_update_editor_identity(uuid,text,text), public.research_sync_home(uuid,text), public.research_reorder_projects(uuid[]) from public, anon;
grant execute on function public.research_save_editor_draft(uuid,integer,jsonb), public.research_publish_editor_draft(uuid,integer),
  public.research_update_editor_identity(uuid,text,text), public.research_sync_home(uuid,text), public.research_reorder_projects(uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;
