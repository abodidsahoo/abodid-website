-- Run as the database owner. Every fixture and mutation is rolled back.
begin;
select set_config('request.jwt.claim.sub', (select id::text from public.profiles where role='admin' limit 1), true);
set local role authenticated;
do $$
declare
  fixture_id uuid := gen_random_uuid();
  fixture_slug text := 'research-studio-check-' || fixture_id::text;
  document jsonb;
  version integer;
  caught boolean;
begin
  insert into public.research(id,slug,title,published,visible) values(fixture_id,fixture_slug,'Original title',false,true);
  document := jsonb_build_object('title','Draft title','oneLineDescription','Research proposition','coverUrl','/test-cover.jpg',
    'context','Inquiry','outcomeText','Research result','blocks','[]'::jsonb,
    'taxonomies','[{"groupType":"genre","label":"Photography"},{"groupType":"role","label":"Researcher"},{"groupType":"theme","label":"Memory"}]'::jsonb,
    'caseStudyConfig','{"layout":"pop"}'::jsonb,
    'research','{"featured":true,"showOnHome":true,"accent":"orange","experimentUrl":"/lab/test"}'::jsonb);
  version := public.research_save_editor_draft(fixture_id,0,document);
  if version<>1 then raise exception 'Initial draft version is incorrect'; end if;
  if (select title from public.research where id=fixture_id)<>'Original title' then raise exception 'Draft changed public content'; end if;
  if exists(select 1 from public.featured_projects where slug=fixture_slug) then raise exception 'Draft changed homepage'; end if;
  caught := false;
  begin perform public.research_save_editor_draft(fixture_id,0,document);
  exception when others then if sqlerrm like '%RESEARCH_CONFLICT%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Stale draft save was accepted'; end if;
  version := public.research_save_editor_draft(fixture_id,1,document);
  caught := false;
  begin perform public.research_publish_editor_draft(fixture_id,1);
  exception when others then if sqlerrm like '%RESEARCH_CONFLICT%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Stale draft publish was accepted'; end if;
  perform public.research_publish_editor_draft(fixture_id,version);
  if not exists(select 1 from public.research where id=fixture_id and title='Draft title' and published and featured
    and genre='Photography' and role='Researcher' and tags=array['Memory'] and editor_settings #>> '{caseStudyConfig,layout}'='pop') then
    raise exception 'Publish did not transfer the research document';
  end if;
  if not exists(select 1 from public.featured_projects where slug=fixture_slug and show_on_home and visible and href='/research/'||fixture_slug) then
    raise exception 'Publish did not sync homepage';
  end if;
  perform public.research_update_editor_identity(fixture_id,fixture_slug||'-renamed',null);
  if exists(select 1 from public.featured_projects where slug=fixture_slug and visible) then raise exception 'Old homepage link remains visible'; end if;
  if not exists(select 1 from public.featured_projects where slug=fixture_slug||'-renamed' and visible and href='/research/'||fixture_slug||'-renamed') then
    raise exception 'Renamed homepage link is incorrect';
  end if;
  perform public.research_update_editor_identity(fixture_id,null,'archived');
  if exists(select 1 from public.featured_projects where slug=fixture_slug||'-renamed' and visible) then raise exception 'Archived homepage item remains visible'; end if;
  if not exists(select 1 from public.research where id=fixture_id and not visible and not published) then raise exception 'Archive failed'; end if;
  if not exists(select 1 from public.research_project_backups where project_id=fixture_id and snapshot->>'title'='Original title') then raise exception 'Publish backup missing'; end if;
  perform public.research_update_editor_identity(fixture_id,null,'draft');
  if not exists(select 1 from public.research where id=fixture_id and visible and not published) then raise exception 'Restore failed'; end if;
  caught := false;
  begin perform public.research_reorder_projects(array[fixture_id]);
  exception when others then if sqlerrm like '%Reload projects%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Incomplete order was accepted'; end if;
  perform public.research_reorder_projects((select array_agg(id order by sort_order desc, id) from public.research));
end;
$$;
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
do $$
declare caught boolean := false;
begin
  if exists(select 1 from public.research_project_drafts) then raise exception 'Non-admin can read drafts'; end if;
  begin perform public.research_save_editor_draft(gen_random_uuid(),0,'{}');
  exception when others then if sqlerrm like '%ADMIN_ACCESS_DENIED%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Non-admin can write drafts'; end if;
end;
$$;
reset role;
set local role anon;
do $$
declare caught boolean := false;
begin
  begin perform 1 from public.research_project_drafts;
  exception when insufficient_privilege then caught:=true; end;
  if not caught then raise exception 'Anonymous draft access is granted'; end if;
end;
$$;
reset role;
rollback;
select 'Research studio draft, publish, placement, rename, archive, order and access checks passed; all fixtures rolled back.' as result;
