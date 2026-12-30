-- Fix anonymous/public reads on `hub_resources`.
-- Migration 20261009120000 revoked SELECT on `public.profiles` from `anon`,
-- which caused legacy RLS policies on `hub_resources` (assigned to `public`)
-- that subquery `public.profiles` directly to fail with
-- `42501 permission denied for table profiles` even for approved public rows.
--
-- Replace those direct subqueries with the existing SECURITY DEFINER helpers
-- `public.curation_is_staff()` and `public.curation_is_admin()` scoped to `authenticated`.

begin;

drop policy if exists "Admins can delete resources." on public.hub_resources;
drop policy if exists "Admins can update all resources." on public.hub_resources;
drop policy if exists "Admins can view all resources." on public.hub_resources;
drop policy if exists "Staff can view all resources." on public.hub_resources;
drop policy if exists "Staff can update all resources." on public.hub_resources;
drop policy if exists "Curators can view all resources." on public.hub_resources;
drop policy if exists "Curators can update all resources." on public.hub_resources;
drop policy if exists "Anyone can view approved resources." on public.hub_resources;
drop policy if exists "Approved resources are viewable by everyone." on public.hub_resources;

create policy "Approved resources are viewable by everyone."
on public.hub_resources
for select
to anon, authenticated
using (status = 'approved');

create policy "Staff can view all resources."
on public.hub_resources
for select
to authenticated
using (public.curation_is_staff());

create policy "Staff can update all resources."
on public.hub_resources
for update
to authenticated
using (public.curation_is_staff())
with check (public.curation_is_staff());

create policy "Admins can delete resources."
on public.hub_resources
for delete
to authenticated
using (public.curation_is_admin());

-- Ensure anon/authenticated can read `hub_resources` under RLS.
grant select on table public.hub_resources to anon, authenticated;

commit;
