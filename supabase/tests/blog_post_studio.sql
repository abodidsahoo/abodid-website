-- Run as the database owner. Every fixture and mutation is rolled back.
begin;
select set_config('request.jwt.claim.sub', (select id::text from public.profiles where role='admin' limit 1), true);
set local role authenticated;
do $$
declare
  fixture_id uuid := gen_random_uuid();
  fixture_slug text := 'blog-studio-check-' || fixture_id::text;
  document jsonb;
  version integer;
  caught boolean;
begin
  insert into public.blog(id,slug,title,published,archived,published_at,category)
  values(fixture_id,fixture_slug,'Original post',false,false,null,array['archived']);

  document := jsonb_build_object(
    'title','Draft post',
    'oneLineDescription','Post excerpt',
    'coverUrl','/test-cover.jpg',
    'metaDescription','SEO summary',
    'legacyMarkdown','## Opening' || E'\n\n' || 'Published paragraph',
    'blocks','[{"id":"b1","blockType":"heading","content":{"text":"Opening","level":2}},{"id":"b2","blockType":"body_text","content":{"text":"Published paragraph"}}]'::jsonb,
    'taxonomies','[{"groupType":"category","label":"Journal"},{"groupType":"theme","label":"Photography"}]'::jsonb,
    'blog','{"publishedAt":"2026-04-12T10:30:00Z"}'::jsonb,
    'seoTitle','Custom SEO title',
    'searchVisible',false
  );

  version := public.blog_save_editor_draft(fixture_id,0,document);
  if version<>1 then raise exception 'Initial blog draft version is incorrect'; end if;
  if (select title from public.blog where id=fixture_id)<>'Original post' then raise exception 'Draft changed public blog row'; end if;
  if (select published from public.blog where id=fixture_id) then raise exception 'Draft published public blog row'; end if;

  caught := false;
  begin perform public.blog_save_editor_draft(fixture_id,0,document);
  exception when others then if sqlerrm like '%BLOG_CONFLICT%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Stale blog draft save was accepted'; end if;

  version := public.blog_save_editor_draft(fixture_id,1,document);
  caught := false;
  begin perform public.blog_publish_editor_draft(fixture_id,1);
  exception when others then if sqlerrm like '%BLOG_CONFLICT%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Stale blog draft publish was accepted'; end if;

  perform public.blog_publish_editor_draft(fixture_id,version);
  if not exists(
    select 1 from public.blog
    where id=fixture_id and title='Draft post' and published and not archived
      and category=array['Journal'] and tags=array['Photography']
      and meta_description='SEO summary'
      and editor_settings->>'seoTitle'='Custom SEO title'
      and published_at='2026-04-12T10:30:00Z'::timestamptz
  ) then
    raise exception 'Publish did not transfer the blog document';
  end if;

  if not exists(select 1 from public.blog_project_backups where project_id=fixture_id and snapshot->>'title'='Original post') then
    raise exception 'Blog publish backup missing';
  end if;

  perform public.blog_update_editor_identity(fixture_id,fixture_slug||'-renamed',null);
  if not exists(select 1 from public.blog where id=fixture_id and slug=fixture_slug||'-renamed') then
    raise exception 'Blog slug rename failed';
  end if;

  perform public.blog_update_editor_identity(fixture_id,null,'archived');
  if not exists(select 1 from public.blog where id=fixture_id and archived and not published) then
    raise exception 'Blog archive failed';
  end if;

  perform public.blog_update_editor_identity(fixture_id,null,'draft');
  if not exists(select 1 from public.blog where id=fixture_id and not archived and not published and not ('archived' = any(coalesce(category,'{}')))) then
    raise exception 'Blog restore to draft failed';
  end if;

  caught := false;
  begin perform public.blog_reorder_projects(array[fixture_id]);
  exception when others then if sqlerrm like '%Reload projects%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Incomplete blog order was accepted'; end if;

  perform public.blog_reorder_projects((select array_agg(id order by sort_order desc, id) from public.blog));
end;
$$;
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
do $$
declare caught boolean := false;
begin
  if exists(select 1 from public.blog_project_drafts) then raise exception 'Non-admin can read blog drafts'; end if;
  begin perform public.blog_save_editor_draft(gen_random_uuid(),0,'{}');
  exception when others then if sqlerrm like '%ADMIN_ACCESS_DENIED%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Non-admin can write blog drafts'; end if;
end;
$$;
reset role;
set local role anon;
do $$
declare caught boolean := false;
begin
  begin perform 1 from public.blog_project_drafts;
  exception when insufficient_privilege then caught:=true; end;
  if not caught then raise exception 'Anonymous blog draft access is granted'; end if;
end;
$$;
reset role;
rollback;
select 'Blog studio draft, publish, rename, archive, restore, order and access checks passed; all fixtures rolled back.' as result;
