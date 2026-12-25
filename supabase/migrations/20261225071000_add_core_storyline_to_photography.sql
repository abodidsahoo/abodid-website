begin;

alter table public.photography
  add column if not exists core_storyline text not null default '';

notify pgrst, 'reload schema';

commit;
