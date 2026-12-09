-- Automatically maintained search index. No model-generated tags are written.
-- All vectors, jobs, query caches and dispatch tokens stay outside the Data API.
create table moodboard_private.image_embeddings (
    item_id uuid primary key references public.moodboard_items(id) on delete cascade,
    input_text text not null,
    content_hash text not null,
    model text not null default 'openai/text-embedding-3-small',
    embedding extensions.vector(1536),
    indexed_at timestamptz,
    next_attempt_at timestamptz not null default now(),
    attempts integer not null default 0,
    processing_token uuid,
    last_error text
);
create index moodboard_embeddings_pending on moodboard_private.image_embeddings(next_attempt_at)
    where embedding is null;
alter table moodboard_private.image_embeddings enable row level security;
revoke all on moodboard_private.image_embeddings from public, anon, authenticated;
grant select, insert, update, delete on moodboard_private.image_embeddings to service_role;

create table moodboard_private.embedding_dispatch (
    singleton boolean primary key default true check (singleton),
    enabled boolean not null default false,
    worker_url text,
    dispatch_token uuid,
    lease_token uuid,
    lease_until timestamptz,
    last_error text
);
insert into moodboard_private.embedding_dispatch(singleton) values (true);
alter table moodboard_private.embedding_dispatch enable row level security;
revoke all on moodboard_private.embedding_dispatch from public, anon, authenticated;
grant select, update on moodboard_private.embedding_dispatch to service_role;

create table moodboard_private.query_embeddings (
    query_hash text primary key check (length(query_hash) = 64),
    embedding extensions.vector(1536) not null,
    model text not null default 'openai/text-embedding-3-small',
    created_at timestamptz not null default now()
);
alter table moodboard_private.query_embeddings enable row level security;
revoke all on moodboard_private.query_embeddings from public, anon, authenticated;
grant select, insert, update, delete on moodboard_private.query_embeddings to service_role;

create function moodboard_private.embedding_input(item public.moodboard_items)
returns text language sql immutable set search_path = '' as $$
    select left(concat_ws(E'\n',
        case when cardinality(item.tags) > 0 then 'Tags: ' || (
            select string_agg(tag, ', ' order by tag) from (
                select distinct lower(btrim(t)) tag from unnest(item.tags) t
                where nullif(btrim(t), '') is not null
            ) tags
        ) end,
        case when nullif(btrim(item.title), '') is not null
            and lower(btrim(item.title)) not in ('untitled', 'untitled mood')
            then 'Title: ' || btrim(item.title) end,
        case when nullif(btrim(item.artist_name), '') is not null
            then 'Artist: ' || btrim(item.artist_name) end
    ), 12000);
$$;
revoke all on function moodboard_private.embedding_input(public.moodboard_items) from public, anon, authenticated;
grant execute on function moodboard_private.embedding_input(public.moodboard_items) to service_role;

-- The single state row prevents duplicate workers. pg_net sends only on commit.
create function moodboard_private.dispatch_embeddings()
returns bigint language plpgsql security invoker set search_path = '' as $$
declare state moodboard_private.embedding_dispatch; request_id bigint;
begin
    select * into state from moodboard_private.embedding_dispatch
    where singleton and enabled and worker_url is not null
        and (lease_until is null or lease_until < now())
    for update skip locked;
    if not found or not exists (
        select 1 from moodboard_private.image_embeddings
        where embedding is null and next_attempt_at <= now()
    ) then return null; end if;
    state.dispatch_token := gen_random_uuid();
    update moodboard_private.embedding_dispatch
    set dispatch_token = state.dispatch_token, lease_token = null,
        lease_until = now() + interval '2 minutes' where singleton;
    select net.http_post(url := state.worker_url,
        headers := '{"Content-Type":"application/json"}'::jsonb,
        body := jsonb_build_object('token', state.dispatch_token),
        timeout_milliseconds := 55000) into request_id;
    return request_id;
end;
$$;
revoke all on function moodboard_private.dispatch_embeddings() from public, anon, authenticated;
grant execute on function moodboard_private.dispatch_embeddings() to service_role;

-- A trigger needs owner privileges to maintain the private index after an admin
-- writes an image. It is not a callable public endpoint and accepts no arguments.
create function moodboard_private.sync_image_embedding()
returns trigger language plpgsql security definer set search_path = '' as $$
declare content text;
begin
    if not new.published then
        delete from moodboard_private.image_embeddings where item_id = new.id;
        return null;
    end if;
    content := moodboard_private.embedding_input(new);
    if content = '' then
        delete from moodboard_private.image_embeddings where item_id = new.id;
        return null;
    end if;
    insert into moodboard_private.image_embeddings as existing(item_id, input_text, content_hash)
    values (new.id, content, md5(content))
    on conflict (item_id) do update set
        input_text = excluded.input_text, content_hash = excluded.content_hash,
        embedding = null, indexed_at = null, processing_token = null,
        attempts = 0, next_attempt_at = now(), last_error = null
    where existing.content_hash is distinct from excluded.content_hash;
    return null;
end;
$$;
revoke all on function moodboard_private.sync_image_embedding() from public, anon, authenticated;
create trigger moodboard_sync_embedding after insert or update of title, artist_name, tags, published
on public.moodboard_items for each row execute function moodboard_private.sync_image_embedding();

create function public.claim_moodboard_embeddings(p_token uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare lease uuid := gen_random_uuid(); jobs jsonb;
begin
    update moodboard_private.embedding_dispatch
    set dispatch_token = null, lease_token = lease, lease_until = now() + interval '2 minutes'
    where singleton and enabled and dispatch_token = p_token and lease_until > now();
    if not found then return null; end if;
    with selected as (
        select item_id from moodboard_private.image_embeddings
        where embedding is null and next_attempt_at <= now()
        order by next_attempt_at, item_id limit 64 for update skip locked
    ), claimed as (
        update moodboard_private.image_embeddings e set processing_token = lease
        from selected where e.item_id = selected.item_id
        returning e.item_id, e.input_text, e.content_hash
    ) select coalesce(jsonb_agg(jsonb_build_object('id',item_id,'input',input_text,'hash',content_hash)), '[]'::jsonb)
    into jobs from claimed;
    return jsonb_build_object('lease',lease,'jobs',jobs);
end;
$$;

create function public.complete_moodboard_embeddings(p_lease uuid, p_results jsonb default '[]', p_error text default null)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
    perform 1 from moodboard_private.embedding_dispatch
    where singleton and lease_token = p_lease and lease_until > now() for update;
    if not found then return false; end if;
    if p_error is null then
        -- Concurrent edits reset the token/hash; an old response cannot overwrite them.
        update moodboard_private.image_embeddings e
        set embedding = (r->>'embedding')::extensions.vector(1536), indexed_at = now(),
            processing_token = null, attempts = 0, last_error = null
        from jsonb_array_elements(p_results) r
        where e.item_id = (r->>'id')::uuid and e.content_hash = r->>'hash'
            and e.processing_token = p_lease and r->>'embedding' is not null;
    end if;
    update moodboard_private.image_embeddings
    set processing_token = null, attempts = attempts + 1,
        last_error = left(coalesce(p_error,'Incomplete embedding response.'),500),
        next_attempt_at = now() + make_interval(secs => least(3600, 30 * power(2, least(attempts,7)))::integer)
    where processing_token = p_lease;
    update moodboard_private.embedding_dispatch
    set dispatch_token = null, lease_token = null, lease_until = null, last_error = left(p_error,500)
    where singleton;
    perform moodboard_private.dispatch_embeddings();
    return true;
end;
$$;

-- One consistent payload for the CDN catalogue and live search. Only published
-- public image fields are selected, never private master_tagging analysis.
create function moodboard_private.public_images(p_ids uuid[] default null)
returns table(item_id uuid, item jsonb) language sql stable set search_path = '' as $$
    select m.id, jsonb_build_object(
        'id',m.id,'title',coalesce(nullif(btrim(m.title),''),'Untitled Mood'),
        'artistName',coalesce(btrim(m.artist_name),''),
        'tags',coalesce((select jsonb_agg(btrim(t)) from unnest(m.tags) t where nullif(btrim(t),'') is not null),'[]'::jsonb),
        'imageUrl',coalesce(v1600.public_url,a.public_url,m.image_url),
        'thumbnailUrl',coalesce(v800.public_url,v1600.public_url,a.public_url,m.image_url),
        'originalUrl',coalesce(a.public_url,m.image_url),
        'sourceUrl',coalesce(m.source_url,''),'imageWidth',m.image_width,
        'imageHeight',m.image_height,'aspectRatio',m.aspect_ratio,
        'createdAt',m.created_at,'updatedAt',m.updated_at,
        'palette',m.palette
    )
    from public.moodboard_items m
    left join public.media_assets a on a.storage_provider = 'cloudflare_r2' and a.storage_bucket = 'assets'
        and a.object_key = case when m.storage_path like 'assets/%' then substr(m.storage_path,8) else m.storage_path end
    left join public.media_variants v800 on v800.asset_id=a.id and v800.variant_key='800'
    left join public.media_variants v1600 on v1600.asset_id=a.id and v1600.variant_key='1600'
    where m.published and (p_ids is null or m.id = any(p_ids));
$$;
revoke all on function moodboard_private.public_images(uuid[]) from public, anon, authenticated;
grant execute on function moodboard_private.public_images(uuid[]) to service_role;

-- Small corpus: exact vector comparison avoids approximate-index recall loss.
create function public.search_moodboard_semantic(p_embedding extensions.vector(1536), p_query text,
    p_threshold double precision default 0.28, p_limit integer default 120)
returns jsonb language sql stable security invoker set search_path = '', extensions as $$
    with candidates as materialized (
        select e.item_id, 1 - (e.embedding <=> p_embedding) similarity,
            case when to_tsvector('simple',e.input_text) @@ websearch_to_tsquery('simple',left(p_query,500))
                then 0.08 else 0 end keyword_boost
        from moodboard_private.image_embeddings e
        join public.moodboard_items m on m.id=e.item_id and m.published
        where e.embedding is not null and e.model='openai/text-embedding-3-small'
    ), ranked as (
        select * from candidates where similarity >= greatest(0.15,least(p_threshold,0.9))
        order by similarity + keyword_boost desc, item_id limit greatest(1,least(p_limit,200))
    ) select jsonb_build_object('items',coalesce((
        select jsonb_agg(i.item || jsonb_build_object('similarity',r.similarity)
            order by r.similarity+r.keyword_boost desc,r.item_id)
        from ranked r cross join lateral moodboard_private.public_images(array[r.item_id]) i
    ),'[]'::jsonb));
$$;

create function public.prepare_moodboard_semantic_search(p_key_hash text, p_query_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare permitted boolean; retry integer; cached extensions.vector(1536);
begin
    select allowed,retry_after_seconds into permitted,retry
    from public.consume_contact_rate_limit(p_key_hash,30,60);
    if not permitted then return jsonb_build_object('allowed',false,'retryAfter',retry); end if;
    select embedding into cached from moodboard_private.query_embeddings
    where query_hash=p_query_hash and model='openai/text-embedding-3-small' and created_at > now()-interval '30 days';
    return jsonb_build_object('allowed',true,'embedding',cached);
end;
$$;

create function public.save_moodboard_query_embedding(p_query_hash text,p_embedding extensions.vector(1536))
returns void language plpgsql security invoker set search_path = '' as $$
begin
    insert into moodboard_private.query_embeddings(query_hash,embedding) values(p_query_hash,p_embedding)
    on conflict(query_hash) do update set embedding=excluded.embedding, created_at=now(),model=excluded.model;
    delete from moodboard_private.query_embeddings where created_at < now()-interval '30 days';
end;
$$;

revoke all on function public.claim_moodboard_embeddings(uuid) from public,anon,authenticated;
revoke all on function public.complete_moodboard_embeddings(uuid,jsonb,text) from public,anon,authenticated;
revoke all on function public.search_moodboard_semantic(extensions.vector,text,double precision,integer) from public,anon,authenticated;
revoke all on function public.prepare_moodboard_semantic_search(text,text) from public,anon,authenticated;
revoke all on function public.save_moodboard_query_embedding(text,extensions.vector) from public,anon,authenticated;
grant execute on function public.claim_moodboard_embeddings(uuid) to service_role;
grant execute on function public.complete_moodboard_embeddings(uuid,jsonb,text) to service_role;
grant execute on function public.search_moodboard_semantic(extensions.vector,text,double precision,integer) to service_role;
grant execute on function public.prepare_moodboard_semantic_search(text,text) to service_role;
grant execute on function public.save_moodboard_query_embedding(text,extensions.vector) to service_role;

-- Add public rendering fields to the backward-compatible v1 file so new images
-- can join the static gallery without a deployment. Extend dirty detection too.
create or replace function public.read_moodboard_search_snapshot(p_lease uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
    select jsonb_build_object('schemaVersion',1,'revision',state.revision,'generatedAt',now(),
        'items',coalesce((select jsonb_agg(item order by item_id) from moodboard_private.public_images()),'[]'::jsonb))
    from moodboard_private.search_publication state where state.singleton
        and state.lease_token=p_lease and state.lease_until>now();
$$;
create or replace function moodboard_private.mark_search_dirty()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if TG_OP = 'UPDATE' then
        if (OLD.title,OLD.artist_name,OLD.tags,OLD.published,OLD.image_url,OLD.storage_path,
            OLD.source_url,OLD.image_width,OLD.image_height,OLD.aspect_ratio,OLD.palette)
            is not distinct from (NEW.title,NEW.artist_name,NEW.tags,NEW.published,NEW.image_url,NEW.storage_path,
            NEW.source_url,NEW.image_width,NEW.image_height,NEW.aspect_ratio,NEW.palette)
            or (not OLD.published and not NEW.published) then return null; end if;
    elsif TG_OP = 'INSERT' then
        if not NEW.published then return null; end if;
    elsif TG_OP = 'DELETE' then
        if not OLD.published then return null; end if;
    end if;
    update moodboard_private.search_publication set revision=revision+1,changed_at=now() where singleton;
    return null;
end;
$$;

-- Seed only searchable published records. This generates embeddings, not tags.
insert into moodboard_private.image_embeddings(item_id,input_text,content_hash)
select m.id,moodboard_private.embedding_input(m),md5(moodboard_private.embedding_input(m))
from public.moodboard_items m where m.published and moodboard_private.embedding_input(m)<>'';
select cron.schedule('moodboard-embed-ready','10 seconds','select moodboard_private.dispatch_embeddings();');
update moodboard_private.search_publication set revision=revision+1,changed_at=now() where singleton;
