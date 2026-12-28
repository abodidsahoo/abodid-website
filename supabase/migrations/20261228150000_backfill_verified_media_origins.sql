-- The archived Supabase-to-R2 migration mapped explicitly named Into the Flux
-- files to this project folder. Require both that immutable folder and the
-- project name in the original object filename. Generic/reused folders and
-- anonymous filenames provide insufficient evidence of upload origin.
do $$
declare
    media_before jsonb;
    projects_before jsonb;
begin
    lock table public.portfolio_projects in share mode;
    lock table public.media_assets in share row exclusive mode;

    select jsonb_agg(to_jsonb(a) - 'origin_project_id' - 'updated_at' order by a.id)
    into media_before from public.media_assets a;
    select jsonb_agg(to_jsonb(p) order by p.id)
    into projects_before from public.portfolio_projects p;

    update public.media_assets a
    set origin_project_id = p.id
    from public.portfolio_projects p
    where a.origin_project_id is null
      and a.storage_provider = 'cloudflare_r2'
      and p.slug = 'into-the-flux'
      and p.storage_folder = p.slug
      and starts_with(a.object_key, 'photos/originals/' || p.storage_folder || '/')
      and strpos(lower(split_part(a.object_key, '/', 4)), p.slug || '-') > 0;

    if media_before is distinct from (
        select jsonb_agg(to_jsonb(a) - 'origin_project_id' - 'updated_at' order by a.id)
        from public.media_assets a
    ) then
        raise exception 'Origin backfill changed protected media fields';
    end if;
    if projects_before is distinct from (
        select jsonb_agg(to_jsonb(p) order by p.id) from public.portfolio_projects p
    ) then
        raise exception 'Origin backfill changed project content';
    end if;
end;
$$;
