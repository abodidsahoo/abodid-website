begin;

-- Public settings contain only the last explicitly published document.
alter table public.blog add column if not exists updated_at timestamptz;
alter table public.blog add column if not exists archived boolean not null default false;
alter table public.blog add column if not exists editor_settings jsonb not null default '{}'::jsonb
  check (jsonb_typeof(editor_settings) = 'object');

-- Keep unpublished writing out of the publicly readable blog table.
create table public.blog_project_drafts (
  project_id uuid primary key references public.blog(id) on delete cascade,
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  lock_version integer not null default 1 check (lock_version > 0),
  updated_at timestamptz not null default now()
);
create table public.blog_project_backups (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.blog(id) on delete cascade,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);
create index blog_project_backups_project_idx on public.blog_project_backups(project_id, created_at desc);

alter table public.blog_project_drafts enable row level security;
alter table public.blog_project_backups enable row level security;
revoke all on public.blog_project_drafts, public.blog_project_backups from anon, authenticated;
grant select, insert, update on public.blog_project_drafts to authenticated;
grant select, insert on public.blog_project_backups to authenticated;
create policy blog_drafts_admin on public.blog_project_drafts for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy blog_backups_admin_read on public.blog_project_backups for select to authenticated
  using ((select public.is_admin()));
create policy blog_backups_admin_insert on public.blog_project_backups for insert to authenticated
  with check ((select public.is_admin()));

create function public.blog_save_editor_draft(p_project_id uuid, p_expected_version integer, p_document jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare current_version integer; next_version integer;
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  if jsonb_typeof(p_document) is distinct from 'object' then raise exception 'Invalid blog document'; end if;
  perform 1 from public.blog where id = p_project_id for update;
  if not found then raise exception 'BLOG_PROJECT_NOT_FOUND'; end if;
  select lock_version into current_version from public.blog_project_drafts where project_id = p_project_id;
  if p_expected_version is null or coalesce(current_version, 0) <> p_expected_version then raise exception 'BLOG_CONFLICT'; end if;
  next_version := coalesce(current_version, 0) + 1;
  insert into public.blog_project_drafts(project_id, document, lock_version)
  values (p_project_id, p_document - 'lockVersion', next_version)
  on conflict (project_id) do update set document = excluded.document, lock_version = excluded.lock_version, updated_at = now();
  return next_version;
end;
$$;

create function public.blog_publish_editor_draft(p_project_id uuid, p_expected_version integer)
returns void language plpgsql security invoker set search_path = '' as $$
declare d jsonb; version integer; previous public.blog%rowtype;
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  select * into strict previous from public.blog where id = p_project_id for update;
  select document, lock_version into d, version from public.blog_project_drafts where project_id = p_project_id;
  if p_expected_version is null or version is null or version <> p_expected_version then raise exception 'BLOG_CONFLICT'; end if;
  if coalesce(trim(d->>'title'),'')='' or jsonb_array_length(coalesce(d->'blocks','[]'))=0 then
    raise exception 'A post title and article content are required';
  end if;
  insert into public.blog_project_backups(project_id,snapshot) values(p_project_id,to_jsonb(previous));
  update public.blog set
    title=trim(d->>'title'), excerpt=d->>'oneLineDescription', cover_image=nullif(d->>'coverUrl',''),
    blocks=coalesce(d->'blocks','[]'), content=coalesce(d->>'legacyMarkdown',''),
    category=array(select t->>'label' from jsonb_array_elements(d->'taxonomies') t where t->>'groupType'='category'),
    tags=array(select t->>'label' from jsonb_array_elements(d->'taxonomies') t where t->>'groupType'='theme'),
    meta_description=nullif(d->>'metaDescription',''),
    published_at=coalesce(nullif(d #>> '{blog,publishedAt}','')::timestamptz,published_at,now()),
    published=true, archived=false,
    editor_settings=d - array['blocks','legacyMarkdown','lockVersion','id']::text[], updated_at=now()
  where id=p_project_id;

end;
$$;

create function public.blog_update_editor_identity(p_project_id uuid, p_slug text default null, p_status text default null)
returns void language plpgsql security invoker set search_path = '' as $$
declare old_slug text;
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  select slug into strict old_slug from public.blog where id=p_project_id for update;
  if p_slug is not null and p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'Invalid URL slug'; end if;
  if p_status is not null and p_status not in ('draft','archived') then raise exception 'Use Publish to make a project public'; end if;
  update public.blog set slug=coalesce(p_slug,slug),
    published=case when p_status is not null then false else published end,
    archived=case when p_status='archived' then true when p_status='draft' then false else archived end,
    category=case when p_status='draft' then array_remove(category,'archived') else category end,
    updated_at=now()
    where id=p_project_id;

end;
$$;

create function public.blog_reorder_projects(p_project_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'ADMIN_ACCESS_DENIED'; end if;
  if cardinality(p_project_ids) <> (select count(*) from public.blog)
    or cardinality(p_project_ids) <> (select count(distinct id) from unnest(p_project_ids) id)
    or exists(select 1 from unnest(p_project_ids) id where not exists(select 1 from public.blog r where r.id=id)) then
    raise exception 'Reload projects before reordering';
  end if;
  update public.blog r set sort_order=s.position-1
    from unnest(p_project_ids) with ordinality s(id,position) where r.id=s.id;
end;
$$;

revoke all on function public.blog_save_editor_draft(uuid,integer,jsonb), public.blog_publish_editor_draft(uuid,integer),
  public.blog_update_editor_identity(uuid,text,text), public.blog_reorder_projects(uuid[]) from public, anon;
grant execute on function public.blog_save_editor_draft(uuid,integer,jsonb), public.blog_publish_editor_draft(uuid,integer),
  public.blog_update_editor_identity(uuid,text,text), public.blog_reorder_projects(uuid[]) to authenticated;
notify pgrst, 'reload schema';
commit;
