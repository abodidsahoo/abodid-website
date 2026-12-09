-- Additive, service-only acceleration. Existing notes, embeddings, vector RPC,
-- prompts and ingestion remain available to the original JSON endpoint.
create schema vault_private;
revoke all on schema vault_private from public,anon,authenticated;
grant usage on schema vault_private to service_role;
create table vault_private.corpus_state(singleton boolean primary key default true check(singleton),revision bigint not null default 1);
insert into vault_private.corpus_state(singleton) values(true);
create table vault_private.query_vectors(
  key_hash text primary key check(length(key_hash)=64),model text not null,
  embedding extensions.vector(1536) not null,created_at timestamptz not null default now()
);
create table vault_private.text_cache(
  kind text not null check(kind in ('rewrite','answer')),key_hash text not null check(length(key_hash)=64),
  revision bigint,payload jsonb not null,created_at timestamptz not null default now(),primary key(kind,key_hash)
);
alter table vault_private.corpus_state enable row level security;
alter table vault_private.query_vectors enable row level security;
alter table vault_private.text_cache enable row level security;
revoke all on all tables in schema vault_private from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema vault_private to service_role;

create function vault_private.bump_revision() returns trigger
language plpgsql security definer set search_path='' as $$
begin update vault_private.corpus_state set revision=revision+1 where singleton; return null; end;
$$;
revoke all on function vault_private.bump_revision() from public,anon,authenticated;
create trigger vault_search_chunks_changed after insert or update or delete or truncate on public.obsidian_chunks
for each statement execute function vault_private.bump_revision();
create trigger vault_search_notes_changed after insert or update or delete or truncate on public.obsidian_notes
for each statement execute function vault_private.bump_revision();

create function public.prepare_vault_answer(p_client_hash text,p_answer_key text,p_rewrite_key text)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare allowed_request boolean; retry integer; current_revision bigint; cached_answer jsonb; cached_rewrite jsonb;
begin
 select allowed,retry_after_seconds into allowed_request,retry from public.consume_contact_rate_limit(p_client_hash,12,60);
 if not allowed_request then return jsonb_build_object('allowed',false,'retryAfter',retry); end if;
 select revision into current_revision from vault_private.corpus_state where singleton;
 select payload into cached_answer from vault_private.text_cache
 where kind='answer' and key_hash=p_answer_key and revision=current_revision and created_at>now()-interval '1 hour';
 select payload into cached_rewrite from vault_private.text_cache
 where kind='rewrite' and key_hash=p_rewrite_key and created_at>now()-interval '1 day';
 return jsonb_build_object('allowed',true,'revision',current_revision,'answer',cached_answer,'rewrite',cached_rewrite);
end;
$$;

create function public.retrieve_vault_context(p_query text,p_terms text[],p_embedding_key text,
 p_model text default 'openai/text-embedding-3-small',p_embedding extensions.vector(1536) default null,
 p_tag text default null,p_folder text default null,p_file_path text default null)
returns jsonb language plpgsql security invoker set search_path='',extensions as $$
declare query_vector extensions.vector(1536); vectors jsonb; keywords jsonb; current_revision bigint;
begin
 select revision into current_revision from vault_private.corpus_state where singleton;
 if p_embedding is not null then
   insert into vault_private.query_vectors(key_hash,model,embedding) values(p_embedding_key,p_model,p_embedding)
   on conflict(key_hash) do update set embedding=excluded.embedding,model=excluded.model,created_at=now();
   query_vector:=p_embedding;
 else
   select embedding into query_vector from vault_private.query_vectors where key_hash=p_embedding_key and model=p_model and created_at>now()-interval '30 days';
 end if;
 if query_vector is null then return jsonb_build_object('needsEmbedding',true); end if;
 -- Keep the existing 12-vector / 8-keyword candidate sets and JS rank fusion.
 -- Parent-note privacy/pending state is checked inside both queries before LIMIT.
 with eligible as materialized (
   select c.* from public.obsidian_chunks c where c.is_public
    and not exists(select 1 from public.obsidian_notes n where n.file_path=c.file_path
       and (not n.is_public or n.source_sha like 'pending:%'))
    and (p_tag is null or p_tag=any(c.tags))
    and (p_folder is null or c.folder_path ilike p_folder||'%')
    and (p_file_path is null or c.file_path=p_file_path)
 ), v as (
   select id,note_id,note_title,file_path,folder_path,heading,chunk_index,chunk_text,tags,
    1-(embedding<=>query_vector) similarity from eligible
   where embedding is not null and 1-(embedding<=>query_vector)>0.16
   order by embedding<=>query_vector,id limit 12
 ), k as (
   select id,note_id,note_title,file_path,folder_path,heading,chunk_index,chunk_text,tags from eligible
   where exists(select 1 from unnest(p_terms[1:8]) term where length(term)>=3 and (
      note_title ilike '%'||term||'%' or file_path ilike '%'||term||'%' or chunk_text ilike '%'||term||'%'))
   order by id limit 8
 ) select coalesce((select jsonb_agg(to_jsonb(v)) from v),'[]'::jsonb),
          coalesce((select jsonb_agg(to_jsonb(k)) from k),'[]'::jsonb) into vectors,keywords;
 return jsonb_build_object('revision',current_revision,'vectorRows',vectors,'keywordRows',keywords);
end;
$$;

create function public.cache_vault_text(p_kind text,p_key_hash text,p_payload jsonb,p_revision bigint default null)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_kind not in ('rewrite','answer') or octet_length(p_payload::text)>100000 then return false; end if;
 if p_kind='answer' then
   -- Share the revision lock with edit triggers: validation and the write are
   -- atomic. An in-flight generation cannot cache evidence from an older vault.
   perform 1 from vault_private.corpus_state where singleton and revision=p_revision for share;
   if not found then return false; end if;
 end if;
 insert into vault_private.text_cache(kind,key_hash,revision,payload) values(p_kind,p_key_hash,p_revision,p_payload)
 on conflict(kind,key_hash) do update set revision=excluded.revision,payload=excluded.payload,created_at=now();
 return true;
end;
$$;
revoke all on function public.prepare_vault_answer(text,text,text) from public,anon,authenticated;
revoke all on function public.retrieve_vault_context(text,text[],text,text,extensions.vector,text,text,text) from public,anon,authenticated;
revoke all on function public.cache_vault_text(text,text,jsonb,bigint) from public,anon,authenticated;
grant execute on function public.prepare_vault_answer(text,text,text) to service_role;
grant execute on function public.retrieve_vault_context(text,text[],text,text,extensions.vector,text,text,text) to service_role;
grant execute on function public.cache_vault_text(text,text,jsonb,bigint) to service_role;
select cron.schedule('vault-search-cache-maintenance','35 3 * * *',$job$
 delete from vault_private.query_vectors where created_at<now()-interval '30 days';
 delete from vault_private.text_cache where created_at<now()-interval '1 day';
$job$);
