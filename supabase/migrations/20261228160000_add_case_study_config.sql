-- Additive view update: expose per-project caseStudyConfig JSON from published_content
-- so the public /work/[slug] page reflects admin-panel layout and sticky-sidebar settings.
-- Safe to run without modifying any existing table rows or RPC signatures.

create or replace view public.portfolio_public_projects as
select
  p.id as project_id,
  p.slug,
  p.status,
  p.featured_order,
  p.published_version as revision_number,
  coalesce(nullif(c->>'title', ''), p.title) as title,
  coalesce(c->>'oneLineDescription', '') as one_line_description,
  case when flags.is_limited then '' else coalesce(c->>'context', '') end as context,
  case when flags.is_limited then '' else coalesce(c->>'specificContribution', '') end as specific_contribution,
  nullif(c->>'yearStart', '')::integer as year_start,
  nullif(c->>'yearEnd', '')::integer as year_end,
  case when flags.is_limited then '' else coalesce(c->>'location', '') end as location,
  case when flags.is_limited then '' else coalesce(c->>'duration', '') end as duration,
  case when flags.is_limited then '' else coalesce(c->>'outcomeHeading', '') end as outcome_heading,
  case when flags.is_limited then '' else coalesce(c->>'outcomeText', '') end as outcome_text,
  flags.is_wip as work_in_progress,
  flags.is_limited as limited_public,
  coalesce(c->>'coverUrl', '') as cover_url,
  coalesce(
    public.portfolio_json_uuid(coalesce(c #>> '{coverMedia,id}', c #>> '{coverMedia,assetId}')),
    public.media_asset_id_from_url(c->>'coverUrl')
  ) as cover_media_id,
  public.media_asset_manifest(coalesce(
    public.portfolio_json_uuid(coalesce(c #>> '{coverMedia,id}', c #>> '{coverMedia,assetId}')),
    public.media_asset_id_from_url(c->>'coverUrl')
  )) as cover_media,
  coalesce(c->>'coverAlt', '') as cover_alt,
  coalesce(nullif(c->>'coverFocalX', '')::numeric, 50) as cover_focal_x,
  coalesce(nullif(c->>'coverFocalY', '')::numeric, 50) as cover_focal_y,
  coalesce(c->>'seoTitle', '') as seo_title,
  coalesce(c->>'metaDescription', '') as meta_description,
  coalesce(c->>'socialImageUrl', '') as social_image_url,
  coalesce(
    public.portfolio_json_uuid(coalesce(c #>> '{socialImageMedia,id}', c #>> '{socialImageMedia,assetId}')),
    public.media_asset_id_from_url(c->>'socialImageUrl')
  ) as social_image_media_id,
  public.media_asset_manifest(coalesce(
    public.portfolio_json_uuid(coalesce(c #>> '{socialImageMedia,id}', c #>> '{socialImageMedia,assetId}')),
    public.media_asset_id_from_url(c->>'socialImageUrl')
  )) as social_image_media,
  coalesce((c->>'searchVisible')::boolean, true) as search_visible,
  coalesce(nullif(c->>'layoutStyle', '')::integer, 2) as layout_style,
  coalesce((
    select jsonb_agg(block order by ordinal)
    from jsonb_array_elements(coalesce(c->'blocks', '[]'::jsonb))
      with ordinality as blocks(block, ordinal)
    where coalesce((block->>'visible')::boolean, true)
  ), '[]'::jsonb) as blocks,
  public.portfolio_project_media_manifests(c) as media_assets,
  coalesce(c->'taxonomies', '[]'::jsonb) as taxonomies,
  coalesce(c->'organisations', '[]'::jsonb) as organisations,
  case when flags.is_limited then '[]'::jsonb else coalesce(c->'collaborators', '[]'::jsonb) end as collaborators,
  case when flags.is_limited then '[]'::jsonb else coalesce(c->'links', '[]'::jsonb) end as links,
  coalesce(c->'caseStudyConfig', '{}'::jsonb) as case_study_config
from public.portfolio_projects p
cross join lateral (select p.published_content as c) document
cross join lateral (
  select
    coalesce((c->>'workInProgress')::boolean, false) as is_wip,
    coalesce((c->>'workInProgress')::boolean, false)
      and coalesce((c->>'limitedPublic')::boolean, false) as is_limited
) flags
where p.visibility = 'public'
  and p.status in ('published', 'wip')
  and p.published_content is not null;

grant select on public.portfolio_public_projects to anon, authenticated;
