-- Hide orphaned chunks and validate uncached answer evidence too.
create or replace function public.retrieve_vault_context(p_query text,p_terms text[],p_embedding_key text,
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
    and exists(select 1 from public.obsidian_notes n where n.file_path=c.file_path
       and n.is_public and (n.source_sha is null or n.source_sha not like 'pending:%'))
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

create or replace function public.cache_vault_text(p_kind text,p_key_hash text,p_payload jsonb,p_revision bigint default null)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_kind not in ('rewrite','answer') or octet_length(p_payload::text)>100000 then return false; end if;
 if p_kind='answer' then
   -- Share the revision lock with edit triggers: validation and the write are
   -- atomic. An in-flight generation cannot cache evidence from an older vault.
   perform 1 from vault_private.corpus_state where singleton and revision=p_revision for share;
   if not found then return false; end if;
 end if;
 -- A missing session skips storage, but still validates the evidence revision.
 if p_key_hash is null then return true; end if;
 insert into vault_private.text_cache(kind,key_hash,revision,payload) values(p_kind,p_key_hash,p_revision,p_payload)
 on conflict(kind,key_hash) do update set revision=excluded.revision,payload=excluded.payload,created_at=now();
 return true;
end;
$$;
