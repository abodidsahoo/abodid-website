-- Additive, backward-compatible migration for on-demand AI alt text workflow
-- and independent per-placement contextual alt text overrides.

alter table public.media_assets
  add column if not exists alt_text_source text not null default 'empty'
    check (alt_text_source in ('manual', 'ai', 'empty')),
  add column if not exists alt_text_status text not null default 'idle'
    check (alt_text_status in ('idle', 'pending', 'generating', 'ready', 'failed')),
  add column if not exists alt_text_model text,
  add column if not exists alt_text_generated_at timestamptz,
  add column if not exists alt_text_error text,
  add column if not exists alt_text_suggestion text not null default '',
  add column if not exists alt_text_suggestion_model text,
  add column if not exists alt_text_suggestion_at timestamptz;

-- Backfill provenance for existing descriptions without overwriting any text.
update public.media_assets
set alt_text_source = 'manual'
where btrim(coalesce(alt_text, '')) <> ''
  and alt_text_source = 'empty';

create index if not exists media_assets_missing_alt_idx
  on public.media_assets(storage_provider, storage_bucket, mime_type)
  where deleted_at is null and btrim(coalesce(alt_text, '')) = '' and mime_type like 'image/%';

-- Independent per-placement contextual alt text overrides.
-- Modifying or deleting an override never alters media_assets.alt_text or other placements.
create table if not exists public.media_alt_overrides (
  id uuid primary key default gen_random_uuid(),
  placement_key text not null unique,
  area text not null default 'general',
  entity_id text not null default '',
  slot text not null default '',
  media_asset_id uuid references public.media_assets(id) on delete set null,
  image_url text not null default '',
  object_key text not null default '',
  alt_text_override text not null default '',
  alt_text_source text not null default 'manual'
    check (alt_text_source in ('manual', 'ai')),
  alt_text_model text,
  is_decorative boolean not null default false,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists media_alt_overrides_asset_idx
  on public.media_alt_overrides(media_asset_id)
  where media_asset_id is not null;
create index if not exists media_alt_overrides_area_entity_idx
  on public.media_alt_overrides(area, entity_id);
create index if not exists media_alt_overrides_image_url_idx
  on public.media_alt_overrides(image_url)
  where image_url <> '';

drop trigger if exists media_alt_overrides_touch on public.media_alt_overrides;
create trigger media_alt_overrides_touch
before update on public.media_alt_overrides
for each row execute function public.media_assets_touch_updated_at();

alter table public.media_alt_overrides enable row level security;

-- Public read is required so published Astro pages resolve contextual overrides
-- without needing a service-role key on the client.
drop policy if exists media_alt_overrides_public_read on public.media_alt_overrides;
create policy media_alt_overrides_public_read
on public.media_alt_overrides for select
to anon, authenticated
using (true);

drop policy if exists media_alt_overrides_admin_insert on public.media_alt_overrides;
create policy media_alt_overrides_admin_insert
on public.media_alt_overrides for insert
to authenticated
with check (public.media_assets_is_admin());

drop policy if exists media_alt_overrides_admin_update on public.media_alt_overrides;
create policy media_alt_overrides_admin_update
on public.media_alt_overrides for update
to authenticated
using (public.media_assets_is_admin())
with check (public.media_assets_is_admin());

drop policy if exists media_alt_overrides_admin_delete on public.media_alt_overrides;
create policy media_alt_overrides_admin_delete
on public.media_alt_overrides for delete
to authenticated
using (public.media_assets_is_admin());

grant select on public.media_alt_overrides to anon, authenticated;
grant insert, update, delete on public.media_alt_overrides to authenticated;

-- Extend media_asset_manifest() so portfolio pages also see alt provenance.
create or replace function public.media_asset_manifest(p_asset_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', a.id,
    'url', a.public_url,
    'originalUrl', a.public_url,
    'storagePath', a.object_key,
    'objectKey', a.object_key,
    'originalFilename', a.original_filename,
    'mimeType', a.mime_type,
    'fileSize', a.file_size,
    'width', a.width,
    'height', a.height,
    'alt', a.alt_text,
    'altTextSource', a.alt_text_source,
    'altTextStatus', a.alt_text_status,
    'caption', a.caption,
    'credit', a.credit,
    'focalX', 50,
    'focalY', 50,
    'processingStatus', a.processing_status,
    'processingError', a.processing_error,
    'variants', coalesce((
      select jsonb_object_agg(
        v.variant_key,
        jsonb_build_object(
          'key', v.variant_key,
          'url', v.public_url,
          'width', v.actual_width,
          'height', v.actual_height,
          'targetWidth', v.target_width,
          'fileSize', v.file_size,
          'mimeType', v.mime_type
        )
        order by v.target_width
      )
      from public.media_variants v
      where v.asset_id = a.id
    ), '{}'::jsonb)
  )
  from public.media_assets a
  where a.id = p_asset_id;
$$;
