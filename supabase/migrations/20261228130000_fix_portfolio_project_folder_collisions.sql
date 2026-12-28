-- Allocate immutable, unique media folders for new projects.
create or replace function public.portfolio_create_project(p_title text default 'Untitled project')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_project_id uuid := gen_random_uuid();
  v_title text := coalesce(nullif(trim(p_title), ''), 'Untitled project');
  v_base_slug text := nullif(public.portfolio_slugify(v_title), '');
  v_slug text;
  v_order integer;
  v_content jsonb;
begin
  if not public.portfolio_is_admin() then raise exception 'PORTFOLIO_ADMIN_REQUIRED'; end if;
  v_base_slug := coalesce(v_base_slug, 'untitled-project');
  -- Serialize name allocation so simultaneous creates cannot choose the same slug.
  perform pg_advisory_xact_lock(hashtextextended('portfolio_create_project', 0));
  v_slug := v_base_slug;
  if exists (select 1 from public.portfolio_projects where slug = v_slug) then
    v_slug := v_base_slug || '-' || replace(v_project_id::text, '-', '');
  end if;

  select coalesce(max(featured_order), 0) + 10 into v_order
  from public.portfolio_projects;

  v_content := jsonb_build_object(
    'title', v_title,
    'oneLineDescription', '',
    'context', '',
    'specificContribution', '',
    'yearStart', extract(year from current_date)::integer,
    'yearEnd', null,
    'location', '',
    'duration', '',
    'outcomeHeading', '',
    'outcomeText', '',
    'workInProgress', false,
    'limitedPublic', false,
    'coverUrl', '',
    'coverMedia', null,
    'coverAlt', '',
    'coverFocalX', 50,
    'coverFocalY', 50,
    'seoTitle', '',
    'metaDescription', '',
    'socialImageUrl', '',
    'socialImageMedia', null,
    'searchVisible', true,
    'layoutStyle', 1,
    'blocks', '[]'::jsonb,
    'taxonomies', '[]'::jsonb,
    'organisations', '[]'::jsonb,
    'collaborators', '[]'::jsonb,
    'links', '[]'::jsonb
  );

  insert into public.portfolio_projects(
    id, slug, title, content, storage_folder, featured_order, created_by
  ) values (
    v_project_id,
    v_slug,
    v_title,
    v_content,
    array_to_string((string_to_array(v_base_slug, '-'))[1:5], '-') || '-' || v_project_id::text,
    v_order,
    auth.uid()
  );

  return v_project_id;
end;
$$;
