-- Live regression checks, with all rows, tokens and queued HTTP rolled back.
begin;
do $$
declare
    probe uuid := gen_random_uuid();
    token uuid := gen_random_uuid();
    claim jsonb;
    jobs jsonb;
    old_hash text;
    current_hash text;
    v extensions.vector(1536) := array_fill(1::real,array[1536])::extensions.vector;
    result jsonb;
begin
    assert not has_schema_privilege('anon','moodboard_private','usage');
    assert not has_function_privilege('authenticated','public.claim_moodboard_embeddings(uuid)','execute');
    assert not has_function_privilege('anon','public.search_moodboard_semantic(extensions.vector,text,double precision,integer)','execute');
    assert has_function_privilege('service_role','public.search_moodboard_semantic(extensions.vector,text,double precision,integer)','execute');
    -- Keep the fixture as the only available job, and prevent real dispatches.
    update moodboard_private.embedding_dispatch set enabled=false,worker_url=null,lease_token=null,lease_until=null;
    update moodboard_private.image_embeddings set next_attempt_at=now()+interval '1 day' where embedding is null;
    insert into public.moodboard_items(id,image_url,storage_path,title,tags,published)
    values(probe,'https://example.com/semantic-probe.webp','semantic-regression-'||probe,'',array['longing','stillness'],true);
    assert (select embedding is null and attempts=0 from moodboard_private.image_embeddings where item_id=probe);
    select content_hash into old_hash from moodboard_private.image_embeddings where item_id=probe;
    update public.moodboard_items set tags=array['stillness','longing'] where id=probe;
    assert (select content_hash=old_hash from moodboard_private.image_embeddings where item_id=probe), 'Tag order caused reindex';
    update moodboard_private.embedding_dispatch set enabled=true,dispatch_token=token,lease_until=now()+interval '2 minutes';
    assert public.claim_moodboard_embeddings(gen_random_uuid()) is null;
    claim:=public.claim_moodboard_embeddings(token);
    assert jsonb_array_length(claim->'jobs')=1;
    assert public.claim_moodboard_embeddings(token) is null, 'Token replay accepted';
    update public.moodboard_items set tags=tags||array['tenderness'] where id=probe;
    assert public.complete_moodboard_embeddings((claim->>'lease')::uuid,
        jsonb_build_array(jsonb_build_object('id',probe,'hash',old_hash,'embedding',v)));
    assert (select embedding is null from moodboard_private.image_embeddings where item_id=probe), 'Stale result overwrote edit';
    select content_hash into current_hash from moodboard_private.image_embeddings where item_id=probe;
    assert old_hash<>current_hash;
    token:=gen_random_uuid();
    update moodboard_private.embedding_dispatch set dispatch_token=token,lease_until=now()+interval '2 minutes';
    claim:=public.claim_moodboard_embeddings(token);
    assert public.complete_moodboard_embeddings((claim->>'lease')::uuid,
        jsonb_build_array(jsonb_build_object('id',probe,'hash',current_hash,'embedding',v)));
    result:=public.search_moodboard_semantic(v,'tenderness',0.9,200);
    assert exists(select 1 from jsonb_array_elements(result->'items') x where x->>'id'=probe::text), 'Fresh vector absent';
    update public.moodboard_items set tags=tags where id=probe;
    assert (select embedding is not null from moodboard_private.image_embeddings where item_id=probe), 'No-op invalidated vector';
    update public.moodboard_items set tags=array['stillness'] where id=probe;
    assert (select embedding is null from moodboard_private.image_embeddings where item_id=probe), 'Removed tag retained old vector';
    update public.moodboard_items set published=false where id=probe;
    assert not exists(select 1 from moodboard_private.image_embeddings where item_id=probe), 'Draft kept vector';
    assert not exists(select 1 from moodboard_private.public_images(array[probe])), 'Draft in public catalogue';
    update public.moodboard_items set published=true where id=probe;
    assert exists(select 1 from moodboard_private.image_embeddings where item_id=probe);
    token:=gen_random_uuid();
    update moodboard_private.embedding_dispatch set dispatch_token=token,lease_until=now()+interval '2 minutes';
    claim:=public.claim_moodboard_embeddings(token);
    assert public.complete_moodboard_embeddings((claim->>'lease')::uuid,'[]','Regression retry');
    assert (select attempts=1 and next_attempt_at>now() and last_error='Regression retry'
        from moodboard_private.image_embeddings where item_id=probe), 'Failure not retried with backoff';
    update public.moodboard_items set tags='{}' where id=probe;
    assert not exists(select 1 from moodboard_private.image_embeddings where item_id=probe), 'Empty metadata kept semantic vector';
    update public.moodboard_items set tags=array['reborn'] where id=probe;
    assert exists(select 1 from moodboard_private.image_embeddings where item_id=probe), 'Previously untagged image not queued';
    delete from public.moodboard_items where id=probe;
    assert not exists(select 1 from moodboard_private.image_embeddings where item_id=probe), 'Deleted image left vector';
    assert not exists(select 1 from moodboard_private.public_images(array[probe]));
    perform public.save_moodboard_query_embedding(repeat('a',64),v);
    result:=public.prepare_moodboard_semantic_search(repeat('b',64),repeat('a',64));
    assert (result->>'allowed')::boolean and result->>'embedding' is not null;
end;
$$;
rollback;
