-- Extend media_asset_usage_summary() with direct clickable links ({ label, url })
-- alongside the existing area/count/examples fields (100% backward compatible).

create or replace function public.media_asset_usage_summary(
    p_asset_id uuid default null,
    p_needles text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
    v_needles text[];
    v_asset_needle text := case when p_asset_id is not null then lower(p_asset_id::text) else null end;
    v_sources jsonb := '[]'::jsonb;
    v_total integer := 0;
    v_count integer;
    v_examples jsonb;
    v_links jsonb;
begin
    select coalesce(array_agg(distinct lower(btrim(n))), '{}')
    into v_needles
    from unnest(coalesce(p_needles, '{}')) as n
    where btrim(n) <> '' and length(btrim(n)) >= 4;

    if coalesce(array_length(v_needles, 1), 0) = 0 and v_asset_needle is null then
        return jsonb_build_object('total', 0, 'sources', '[]'::jsonb);
    end if;

    -- Portfolio projects & backups
    select
        count(*),
        to_jsonb(coalesce((array_agg(title order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from (
        select
            coalesce(nullif(p.title, ''), p.slug, 'Untitled project') as title,
            case when nullif(p.slug, '') is not null then '/work/' || p.slug else '/admin/dashboard?section=portfolio' end as url
        from public.portfolio_projects p
        where (v_asset_needle is not null and (
                strpos(lower(coalesce(p.content::text, '')), v_asset_needle) > 0
                or strpos(lower(coalesce(p.published_content::text, '')), v_asset_needle) > 0
              ))
           or exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(p.content::text, '')), n) > 0
                   or strpos(lower(coalesce(p.published_content::text, '')), n) > 0
              )
        union all
        select 'Backup' as title, '/admin/dashboard?section=portfolio' as url
        from public.portfolio_project_backups b
        where (v_asset_needle is not null and strpos(lower(coalesce(b.content::text, '')), v_asset_needle) > 0)
           or exists (select 1 from unnest(v_needles) n where strpos(lower(coalesce(b.content::text, '')), n) > 0)
    ) s;
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb)
        into v_links
        from (
            select jsonb_build_object('label', title, 'url', url) as item
            from (
                select
                    coalesce(nullif(p.title, ''), p.slug, 'Untitled project') as title,
                    case when nullif(p.slug, '') is not null then '/work/' || p.slug else '/admin/dashboard?section=portfolio' end as url
                from public.portfolio_projects p
                where (v_asset_needle is not null and (
                        strpos(lower(coalesce(p.content::text, '')), v_asset_needle) > 0
                        or strpos(lower(coalesce(p.published_content::text, '')), v_asset_needle) > 0
                      ))
                   or exists (
                        select 1 from unnest(v_needles) n
                        where strpos(lower(coalesce(p.content::text, '')), n) > 0
                           or strpos(lower(coalesce(p.published_content::text, '')), n) > 0
                      )
                union all
                select 'Backup' as title, '/admin/dashboard?section=portfolio' as url
                from public.portfolio_project_backups b
                where (v_asset_needle is not null and strpos(lower(coalesce(b.content::text, '')), v_asset_needle) > 0)
                   or exists (select 1 from unnest(v_needles) n where strpos(lower(coalesce(b.content::text, '')), n) > 0)
            ) rows
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Portfolio', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Blog
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), slug) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.blog
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(cover_image, '')), n) > 0
           or strpos(lower(coalesce(content, '')), n) > 0
           or strpos(lower(coalesce(blocks::text, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), slug), 'url', case when nullif(slug, '') is not null then '/blog/' || slug else '/blog' end) as item
            from public.blog
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(cover_image, '')), n) > 0
                   or strpos(lower(coalesce(content, '')), n) > 0
                   or strpos(lower(coalesce(blocks::text, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Blog', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Photography
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), slug) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.photography
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(cover_image, '')), n) > 0
           or strpos(lower(coalesce(gallery_images::text, '')), n) > 0
           or strpos(lower(coalesce(content, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), slug), 'url', case when nullif(slug, '') is not null then '/photography/' || slug else '/photography' end) as item
            from public.photography
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(cover_image, '')), n) > 0
                   or strpos(lower(coalesce(gallery_images::text, '')), n) > 0
                   or strpos(lower(coalesce(content, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Photography', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Photo Stories
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(genre, ''), id::text) order by genre))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.photo_stories
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(photo_url, '')), n) > 0
           or strpos(lower(coalesce(story_markdown, '')), n) > 0
           or strpos(lower(coalesce(sample_story_markdown, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(genre, ''), 'Photo story'), 'url', '/one-photo') as item
            from public.photo_stories
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(photo_url, '')), n) > 0
                   or strpos(lower(coalesce(story_markdown, '')), n) > 0
                   or strpos(lower(coalesce(sample_story_markdown, '')), n) > 0
            )
            order by genre
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Photo Stories', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Moodboard
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), artist_name, 'Item') order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.moodboard_items
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(image_url, '')), n) > 0
           or strpos(lower(coalesce(storage_path, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), artist_name, 'Moodboard item'), 'url', '/moodboard') as item
            from public.moodboard_items
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(image_url, '')), n) > 0
                   or strpos(lower(coalesce(storage_path, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Moodboard', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Newsletters
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(subject, ''), template_name, 'Newsletter') order by subject))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.newsletters
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(blocks::text, '')), n) > 0
           or strpos(lower(coalesce(settings::text, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(subject, ''), template_name, 'Newsletter'), 'url', '/admin/dashboard?section=newsletter') as item
            from public.newsletters
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(blocks::text, '')), n) > 0
                   or strpos(lower(coalesce(settings::text, '')), n) > 0
            )
            order by subject
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Newsletters', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Featured Projects
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), slug) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.featured_projects
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(image_url, '')), n) > 0
           or strpos(lower(coalesce(video_url, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), slug), 'url', case when nullif(slug, '') is not null then '/work/' || slug else '/' end) as item
            from public.featured_projects
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(image_url, '')), n) > 0
                   or strpos(lower(coalesce(video_url, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Featured Projects', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Films
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), slug) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.films
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(thumbnail_url, '')), n) > 0
           or strpos(lower(coalesce(video_url, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), slug), 'url', case when nullif(slug, '') is not null then '/films/' || slug else '/films' end) as item
            from public.films
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(thumbnail_url, '')), n) > 0
                   or strpos(lower(coalesce(video_url, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Films', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Lab Catalogue
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), entry_key) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.lab_catalogue_entries
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(thumbnail_url, '')), n) > 0
           or strpos(lower(coalesce(video_url, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), entry_key), 'url', '/lab') as item
            from public.lab_catalogue_entries
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(thumbnail_url, '')), n) > 0
                   or strpos(lower(coalesce(video_url, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Lab', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Research
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), slug) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.research
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(cover_image, '')), n) > 0
           or strpos(lower(coalesce(gallery_images::text, '')), n) > 0
           or strpos(lower(coalesce(content, '')), n) > 0
           or strpos(lower(coalesce(blocks::text, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), slug), 'url', case when nullif(slug, '') is not null then '/research/' || slug else '/research' end) as item
            from public.research
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(cover_image, '')), n) > 0
                   or strpos(lower(coalesce(gallery_images::text, '')), n) > 0
                   or strpos(lower(coalesce(content, '')), n) > 0
                   or strpos(lower(coalesce(blocks::text, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Research', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Research Papers
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), slug) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.research_papers
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(pdf_url, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), slug), 'url', case when nullif(slug, '') is not null then '/research-papers/' || slug else '/research-papers' end) as item
            from public.research_papers
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(pdf_url, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Research Papers', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Press / Media Mentions
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), publication) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.media_mentions
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(image_url, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), publication, 'Press mention'), 'url', '/press') as item
            from public.media_mentions
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(image_url, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Press', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- SEO Page Metadata
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(page_path, ''), page_title) order by page_path))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.page_metadata
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(og_image_url, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(page_title, ''), page_path), 'url', case when page_path like '/%' then page_path else '/' || coalesce(page_path, '') end) as item
            from public.page_metadata
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(og_image_url, '')), n) > 0
            )
            order by page_path
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'SEO', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Resources
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), id::text) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.hub_resources
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(thumbnail_url, '')), n) > 0
           or strpos(lower(coalesce(url, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), 'Resource'), 'url', '/resources') as item
            from public.hub_resources
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(thumbnail_url, '')), n) > 0
                   or strpos(lower(coalesce(url, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Resources', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- XR Showcase
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(title, ''), slug) order by title))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.xr_showcase_items
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(manual_image_url, '')), n) > 0
           or strpos(lower(coalesce(preview_image_url, '')), n) > 0
           or strpos(lower(coalesce(effective_image_url, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(title, ''), slug), 'url', '/xr-showcase') as item
            from public.xr_showcase_items
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(manual_image_url, '')), n) > 0
                   or strpos(lower(coalesce(preview_image_url, '')), n) > 0
                   or strpos(lower(coalesce(effective_image_url, '')), n) > 0
            )
            order by title
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'XR Showcase', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Brands
    select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(name, ''), id::text) order by name))[1:3], '{}'::text[]))
    into v_count, v_examples
    from public.brands
    where exists (
        select 1 from unnest(v_needles) n
        where strpos(lower(coalesce(logo_url, '')), n) > 0
    );
    if v_count > 0 then
        select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
        from (
            select jsonb_build_object('label', coalesce(nullif(name, ''), 'Brand'), 'url', '/') as item
            from public.brands
            where exists (
                select 1 from unnest(v_needles) n
                where strpos(lower(coalesce(logo_url, '')), n) > 0
            )
            order by name
            limit 5
        ) limited;
        v_total := v_total + v_count;
        v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Brands', 'count', v_count, 'examples', v_examples, 'links', v_links));
    end if;

    -- Social Posts (UUID link)
    if p_asset_id is not null then
        select count(*), to_jsonb(coalesce((array_agg(coalesce(nullif(left(caption, 40), ''), platform) order by created_at desc))[1:3], '{}'::text[]))
        into v_count, v_examples
        from public.social_posts
        where p_asset_id = any(coalesce(media_ids, '{}'));
        if v_count > 0 then
            select coalesce(jsonb_agg(item), '[]'::jsonb) into v_links
            from (
                select jsonb_build_object('label', coalesce(nullif(left(caption, 40), ''), platform, 'Post'), 'url', '/admin/dashboard?section=instagram') as item
                from public.social_posts
                where p_asset_id = any(coalesce(media_ids, '{}'))
                order by created_at desc
                limit 5
            ) limited;
            v_total := v_total + v_count;
            v_sources := v_sources || jsonb_build_array(jsonb_build_object('area', 'Social Posts', 'count', v_count, 'examples', v_examples, 'links', v_links));
        end if;
    end if;

    return jsonb_build_object('total', v_total, 'sources', v_sources);
end;
$function$;

revoke all on function public.media_asset_usage_summary(uuid, text[]) from public, anon, authenticated;
grant execute on function public.media_asset_usage_summary(uuid, text[]) to service_role;
