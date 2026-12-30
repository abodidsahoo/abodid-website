begin;

-- Compare the reviewed JSON values in Postgres and commit all placements together.
-- Photography galleries can be too large for equivalent PostgREST URL filters.
create or replace function public.commit_media_replacement(p_target_id uuid, p_changes jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
    change jsonb;
    table_name text;
    id_column text;
    allowed_columns text[];
    assignments text;
    affected integer;
    updated integer := 0;
begin
    if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) = 0 then
        raise exception 'No affected image references were supplied.' using errcode = '22023';
    end if;

    perform 1 from public.media_assets
        where id = p_target_id and deleted_at is null and mime_type like 'image/%'
        for share;
    if not found then
        raise exception 'The replacement image is no longer available.' using errcode = '40001';
    end if;

    for change in select value from jsonb_array_elements(p_changes)
    loop
        table_name := change->>'table';
        id_column := 'id';
        case table_name
            when 'photography' then allowed_columns := array['cover_image', 'gallery_images', 'content'];
            when 'portfolio_projects' then allowed_columns := array['content', 'published_content', 'lock_version'];
            when 'blog' then allowed_columns := array['cover_image', 'blocks', 'content'];
            when 'research' then allowed_columns := array['cover_image', 'gallery_images', 'blocks', 'content'];
            when 'lab_catalogue_entries' then allowed_columns := array['thumbnail_url', 'blocks'];
            when 'lab_about_drafts', 'blog_project_drafts', 'research_project_drafts' then
                id_column := 'project_id';
                allowed_columns := array['document', 'lock_version'];
            when 'photo_stories' then allowed_columns := array['photo_url', 'story_markdown', 'sample_story_markdown'];
            when 'moodboard_items' then allowed_columns := array['image_url', 'storage_path'];
            when 'newsletters' then allowed_columns := array['blocks', 'settings'];
            when 'social_posts' then allowed_columns := array['media_ids', 'media_order'];
            when 'featured_projects' then allowed_columns := array['image_url'];
            when 'films' then allowed_columns := array['thumbnail_url'];
            when 'media_mentions' then allowed_columns := array['image_url'];
            when 'page_metadata' then allowed_columns := array['og_image_url'];
            when 'hub_resources' then allowed_columns := array['thumbnail_url', 'url'];
            when 'xr_showcase_items' then allowed_columns := array['manual_image_url', 'preview_image_url'];
            when 'brands' then allowed_columns := array['logo_url'];
            else raise exception 'Unsupported image placement.' using errcode = '22023';
        end case;

        if jsonb_typeof(change->'before') is distinct from 'object'
            or jsonb_typeof(change->'after') is distinct from 'object'
            or change->>'id' is null
            or exists (
                select 1 from jsonb_object_keys(change->'after') as columns(name)
                where not (name = any(allowed_columns) and (change->'before') ? name)
            )
            or (table_name in ('newsletters', 'social_posts') and change->'before'->>'status' is distinct from 'draft')
        then
            raise exception 'Invalid image placement fields.' using errcode = '22023';
        end if;

        select string_agg(format('%1$I = src.%1$I', name), ', ' order by name)
        into assignments
        from jsonb_object_keys(change->'after') as columns(name);

        if assignments is null then
            raise exception 'No image placement fields were supplied.' using errcode = '22023';
        end if;

        execute format(
            'update public.%1$I as dst set %2$s
             from jsonb_populate_record(null::public.%1$I, $2) as src
             where dst.%3$I = (jsonb_populate_record(null::public.%1$I, jsonb_build_object($4, $1))).%3$I
               and not exists (
                   select 1 from jsonb_each($3) as expected(key, value)
                   where (to_jsonb(dst) -> expected.key) is distinct from expected.value
               )',
            table_name, assignments, id_column
        ) using change->>'id', change->'after', change->'before', id_column;

        get diagnostics affected = row_count;
        if affected <> 1 then
            raise exception 'An affected record changed. Review a new replacement preview.' using errcode = '40001';
        end if;
        updated := updated + affected;
    end loop;

    return updated;
end;
$$;

revoke all on function public.commit_media_replacement(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.commit_media_replacement(uuid, jsonb) to service_role;

commit;
