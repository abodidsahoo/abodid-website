-- Transactional integration check: no notes, cache or rate-limit rows survive.
begin;
set local role service_role;
do $$
declare result jsonb; revision_before bigint; fixture_vector extensions.vector(1536); saved boolean;
begin
  if has_schema_privilege('anon','vault_private','usage')
    or has_function_privilege('anon','public.prepare_vault_answer(text,text,text)','execute') then
    raise exception 'Anonymous cache access';
  end if;
  select embedding into fixture_vector from public.obsidian_chunks where is_public and embedding is not null limit 1;
  insert into public.obsidian_notes(note_id,note_title,file_path,is_public,content_hash,source_sha)
    values('__vault_speed_fixture__','Vault speed fixture','__vault_speed_fixture__.md',true,'fixture','ready');
  insert into public.obsidian_chunks(id,note_id,note_title,file_path,chunk_index,chunk_text,content_hash,is_public,tags,embedding)
    values(-91111606,'__vault_speed_fixture__','Vault speed fixture','__vault_speed_fixture__.md',0,'uniquevaultfixture content','fixture',true,array['fixture'],fixture_vector);
  result:=public.retrieve_vault_context('uniquevaultfixture',array['uniquevaultfixture'],repeat('e',64),p_embedding=>fixture_vector,p_file_path=>'__vault_speed_fixture__.md');
  if jsonb_array_length(result->'vectorRows')<>1 or jsonb_array_length(result->'keywordRows')<>1 then raise exception 'Missing published fixture'; end if;
  revision_before:=(result->>'revision')::bigint;
  saved:=public.cache_vault_text('answer',repeat('d',64),'{"answer":"fixture"}',revision_before);
  if not saved then raise exception 'Current answer rejected'; end if;
  result:=public.prepare_vault_answer(repeat('c',64),repeat('d',64),null);
  if result->'answer'->>'answer'<>'fixture' then raise exception 'Current answer not cached'; end if;
  -- Reuse the query vector without making another embedding API request.
  result:=public.retrieve_vault_context('uniquevaultfixture',array['uniquevaultfixture'],repeat('e',64),p_file_path=>'__vault_speed_fixture__.md');
  if result ? 'needsEmbedding' then raise exception 'Query vector not reused'; end if;
  update public.obsidian_notes set is_public=false where note_id='__vault_speed_fixture__';
  result:=public.prepare_vault_answer(repeat('c',64),repeat('d',64),null);
  if result->'answer'<>'null'::jsonb then raise exception 'Unpublished evidence still cached'; end if;
  result:=public.retrieve_vault_context('uniquevaultfixture',array['uniquevaultfixture'],repeat('e',64),p_file_path=>'__vault_speed_fixture__.md');
  if jsonb_array_length(result->'vectorRows')<>0 or jsonb_array_length(result->'keywordRows')<>0 then raise exception 'Private parent exposed'; end if;
  if public.cache_vault_text('answer',null,'{}',revision_before) then raise exception 'Stale uncached answer accepted'; end if;
  update public.obsidian_notes set is_public=true,source_sha='pending:fixture' where note_id='__vault_speed_fixture__';
  result:=public.retrieve_vault_context('uniquevaultfixture',array['uniquevaultfixture'],repeat('e',64),p_file_path=>'__vault_speed_fixture__.md');
  if jsonb_array_length(result->'keywordRows')<>0 then raise exception 'Pending note exposed'; end if;
  update public.obsidian_notes set source_sha='ready' where note_id='__vault_speed_fixture__';
  update public.obsidian_chunks set tags=array['changed'] where id=-91111606;
  result:=public.retrieve_vault_context('uniquevaultfixture',array['uniquevaultfixture'],repeat('e',64),p_tag=>'fixture',p_file_path=>'__vault_speed_fixture__.md');
  if jsonb_array_length(result->'vectorRows')<>0 then raise exception 'Removed tag still matches filter'; end if;
  delete from public.obsidian_notes where note_id='__vault_speed_fixture__';
  result:=public.retrieve_vault_context('uniquevaultfixture',array['uniquevaultfixture'],repeat('e',64),p_file_path=>'__vault_speed_fixture__.md');
  if jsonb_array_length(result->'keywordRows')<>0 then raise exception 'Deleted note orphan exposed'; end if;
  delete from public.obsidian_chunks where id=-91111606;
end;
$$;
rollback;
