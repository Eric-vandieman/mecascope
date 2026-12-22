create or replace function public.meca_prestige_reaction_names_page(p_entry uuid,p_reaction text,p_search text,p_offset integer,p_limit integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 with r as (
 select m.pseudo,r.owner_id,coalesce(p.show_reactions,true) as visible
 from public.meca_prestige_feed_reactions r
 join public.meca_prestige_members m on m.user_id=r.owner_id and m.status='approved'
 join public.meca_prestige_feed_entries e on e.id=r.entry_id and e.status='published' and e.parent_id is null
 join public.meca_prestige_members author on author.user_id=e.owner_id and author.status='approved'
 left join public.meca_prestige_community_preferences p on p.owner_id=r.owner_id
 where r.entry_id=p_entry and r.reaction=p_reaction and p_reaction in ('like','love','bravo','wow')
 ), matched as (
 select pseudo,owner_id from r where visible and strpos(lower(pseudo),lower(left(coalesce(p_search,''),100)))>0
 ), page as (
 select pseudo,owner_id from matched order by lower(pseudo),pseudo,owner_id
 limit greatest(1,least(coalesce(p_limit,30),50)) offset greatest(0,coalesce(p_offset,0))
 )
 select jsonb_build_object('total',(select count(*) from r),'anonymous',(select count(*) from r where not visible),
 'matched',(select count(*) from matched),'names',coalesce((select jsonb_agg(pseudo order by lower(pseudo),pseudo,owner_id) from page),'[]'::jsonb));
$$;
revoke all on function public.meca_prestige_reaction_names_page(uuid,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.meca_prestige_reaction_names_page(uuid,text,text,integer,integer) to service_role;
