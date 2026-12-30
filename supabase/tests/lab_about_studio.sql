-- Run as the database owner. Every fixture and mutation is rolled back.
begin;
select set_config('request.jwt.claim.sub', (select id::text from public.profiles where role='admin' limit 1), true);
set local role authenticated;
do $$
declare
  fixture_id uuid := gen_random_uuid();
  fixture_key text := 'lab-studio-check-' || fixture_id::text;
  document jsonb;
  version integer;
  caught boolean;
begin
  insert into public.lab_catalogue_entries(id,entry_key,title,description,destination_path,thumbnail_url,thumbnail_alt,visible,about_published)
  values(fixture_id,fixture_key,'Original experiment','Original card','/lab/'||fixture_key,'/orig.jpg','Alt',true,false);

  document := jsonb_build_object(
    'title','Updated experiment',
    'oneLineDescription','Updated card copy',
    'coverUrl','/test-cover.jpg',
    'coverAlt','Preview alt',
    'outcomeText','Live interactive tool',
    'yearStart',2026,
    'blocks','[{"id":"b1","blockType":"body_text","content":{"text":"About story"}}]'::jsonb,
    'taxonomies','[{"groupType":"discipline","label":"Creative coding"},{"groupType":"role","label":"Designer"}]'::jsonb,
    'caseStudyConfig','{"layout":"split"}'::jsonb,
    'lab',jsonb_build_object(
      'destinationPath','/lab/'||fixture_key,
      'destinationLabel','Launch app',
      'statusLabel','Live',
      'surface','yellow',
      'cardVariant','media',
      'visible',true
    )
  );

  version := public.lab_save_editor_draft(fixture_id,0,document);
  if version<>1 then raise exception 'Initial lab draft version is incorrect'; end if;
  if (select title from public.lab_catalogue_entries where id=fixture_id)<>'Original experiment' then
    raise exception 'Draft changed public lab entry';
  end if;
  if (select about_published from public.lab_catalogue_entries where id=fixture_id) then
    raise exception 'Draft published lab about page';
  end if;

  caught := false;
  begin perform public.lab_save_editor_draft(fixture_id,0,document);
  exception when others then if sqlerrm like '%LAB_CONFLICT%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Stale lab draft save was accepted'; end if;

  version := public.lab_save_editor_draft(fixture_id,1,document);
  caught := false;
  begin perform public.lab_publish_editor_draft(fixture_id,1);
  exception when others then if sqlerrm like '%LAB_CONFLICT%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Stale lab draft publish was accepted'; end if;

  perform public.lab_publish_editor_draft(fixture_id,version);
  if not exists(
    select 1 from public.lab_catalogue_entries
    where id=fixture_id and title='Updated experiment' and about_published and visible
      and discipline='Creative coding' and role='Designer' and surface='yellow'
      and destination_path='/lab/'||fixture_key and destination_label='Launch app'
  ) then
    raise exception 'Publish did not transfer the lab document';
  end if;

  if not exists(select 1 from public.lab_about_backups where project_id=fixture_id and snapshot->>'title'='Original experiment') then
    raise exception 'Lab publish backup missing';
  end if;

  -- Renaming entry_key updates the About page key without touching destination_path.
  perform public.lab_update_editor_identity(fixture_id,fixture_key||'-about',null);
  if not exists(
    select 1 from public.lab_catalogue_entries
    where id=fixture_id and entry_key=fixture_key||'-about' and destination_path='/lab/'||fixture_key
  ) then
    raise exception 'Renaming About key altered destination_path';
  end if;

  perform public.lab_update_editor_identity(fixture_id,null,'archived');
  if not exists(select 1 from public.lab_catalogue_entries where id=fixture_id and not visible and not about_published) then
    raise exception 'Lab hide/archive failed';
  end if;

  perform public.lab_update_editor_identity(fixture_id,null,'draft');
  if not exists(select 1 from public.lab_catalogue_entries where id=fixture_id and visible and not about_published) then
    raise exception 'Lab restore failed';
  end if;
end;
$$;
select set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
do $$
declare caught boolean := false;
begin
  if exists(select 1 from public.lab_about_drafts) then raise exception 'Non-admin can read lab drafts'; end if;
  begin perform public.lab_save_editor_draft(gen_random_uuid(),0,'{}');
  exception when others then if sqlerrm like '%ADMIN_ACCESS_DENIED%' then caught:=true; else raise; end if; end;
  if not caught then raise exception 'Non-admin can write lab drafts'; end if;
end;
$$;
reset role;
set local role anon;
do $$
declare caught boolean := false;
begin
  begin perform 1 from public.lab_about_drafts;
  exception when insufficient_privilege then caught:=true; end;
  if not caught then raise exception 'Anonymous lab draft access is granted'; end if;
end;
$$;
reset role;
rollback;
select 'Lab About studio draft, publish, key-vs-destination isolation, hide/restore and access checks passed; all fixtures rolled back.' as result;
