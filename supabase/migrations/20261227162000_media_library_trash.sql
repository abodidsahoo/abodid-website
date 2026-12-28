-- Two-stage soft delete (30-day Trash) for the Media Library.
-- Moving an item to Trash sets deleted_at without deleting the R2 object,
-- so restoring is instant and published links stay intact during retention.
alter table public.media_assets
    add column if not exists deleted_at timestamptz,
    add column if not exists deleted_by uuid;

create index if not exists media_assets_deleted_at_idx
    on public.media_assets(storage_provider, storage_bucket, deleted_at)
    where deleted_at is not null;

comment on column public.media_assets.deleted_at is
    'Soft-delete timestamp for Media Library Trash (30-day retention before permanent R2 removal).';
