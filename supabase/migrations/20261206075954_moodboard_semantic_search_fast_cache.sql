-- Keep repeated searches to one database round trip, but never cache results.
create or replace function public.search_moodboard_semantic(p_embedding extensions.vector(1536), p_query text,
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
        -- A relative band trims weak tails on strong queries; the absolute
        -- floor still permits an empty result for unrelated questions.
        select * from candidates where similarity >= greatest(0.15,least(p_threshold,0.9),
            (select max(similarity)-0.10 from candidates))
        order by similarity + keyword_boost desc, item_id limit greatest(1,least(p_limit,200))
    ) select jsonb_build_object('items',coalesce((
        select jsonb_agg(i.item || jsonb_build_object('similarity',r.similarity)
            order by r.similarity+r.keyword_boost desc,r.item_id)
        from ranked r cross join lateral moodboard_private.public_images(array[r.item_id]) i
    ),'[]'::jsonb));
$$;

create function public.lookup_moodboard_semantic_search(p_key_hash text,p_query_hash text,p_query text,
    p_threshold double precision default 0.28)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare prepared jsonb;
begin
    prepared:=public.prepare_moodboard_semantic_search(p_key_hash,p_query_hash);
    if not (prepared->>'allowed')::boolean then return prepared; end if;
    if prepared->>'embedding' is not null then
        return public.search_moodboard_semantic((prepared->>'embedding')::extensions.vector(1536),p_query,p_threshold,120)
            || jsonb_build_object('allowed',true,'cached',true);
    end if;
    return jsonb_build_object('allowed',true,'cached',false);
end;
$$;

create function public.finish_moodboard_semantic_search(p_query_hash text,p_embedding extensions.vector(1536),
    p_query text,p_threshold double precision default 0.28)
returns jsonb language plpgsql security invoker set search_path = '' as $$
begin
    perform public.save_moodboard_query_embedding(p_query_hash,p_embedding);
    return public.search_moodboard_semantic(p_embedding,p_query,p_threshold,120);
end;
$$;
revoke all on function public.lookup_moodboard_semantic_search(text,text,text,double precision) from public,anon,authenticated;
revoke all on function public.finish_moodboard_semantic_search(text,extensions.vector,text,double precision) from public,anon,authenticated;
grant execute on function public.lookup_moodboard_semantic_search(text,text,text,double precision) to service_role;
grant execute on function public.finish_moodboard_semantic_search(text,extensions.vector,text,double precision) to service_role;

-- Bound query-cache and sub-minute scheduler history storage.
select cron.schedule('moodboard-search-maintenance','20 3 * * *',$job$
    delete from moodboard_private.query_embeddings where created_at<now()-interval '30 days';
    delete from cron.job_run_details where jobid in (
        select jobid from cron.job where jobname in ('moodboard-embed-ready','moodboard-search-maintenance')
    ) and end_time<now()-interval '7 days';
$job$);
