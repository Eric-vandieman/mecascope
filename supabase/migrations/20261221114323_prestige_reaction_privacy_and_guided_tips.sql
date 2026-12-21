create table public.meca_prestige_community_preferences (
 owner_id uuid primary key references public.meca_prestige_members(user_id) on delete cascade,
 show_reactions boolean not null default true,
 guides_enabled boolean not null default true
);
create table public.meca_prestige_guide_seen (
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 guide_key text not null check(guide_key ~ '^[a-z][a-z0-9-]{0,40}$'),
 seen_at timestamptz not null default now(),
 primary key(owner_id,guide_key)
);
alter table public.meca_prestige_community_preferences enable row level security;
alter table public.meca_prestige_guide_seen enable row level security;
revoke all on public.meca_prestige_community_preferences,public.meca_prestige_guide_seen from public,anon,authenticated;
grant select,insert,update on public.meca_prestige_community_preferences to service_role;
grant select,insert on public.meca_prestige_guide_seen to service_role;
create function public.meca_prestige_save_community_preferences(p_owner uuid,p_show_reactions boolean default null,p_guides_enabled boolean default null)
returns void language sql security invoker set search_path='' as $$
 insert into public.meca_prestige_community_preferences(owner_id,show_reactions,guides_enabled)
 values(p_owner,coalesce(p_show_reactions,true),coalesce(p_guides_enabled,true))
 on conflict(owner_id) do update set show_reactions=coalesce(p_show_reactions,meca_prestige_community_preferences.show_reactions), guides_enabled=coalesce(p_guides_enabled,meca_prestige_community_preferences.guides_enabled);
$$;
create function public.meca_prestige_mark_guide_seen(p_owner uuid,p_guide text)
returns void language sql security invoker set search_path='' as $$
 insert into public.meca_prestige_guide_seen(owner_id,guide_key) values(p_owner,p_guide) on conflict do nothing;
$$;
-- Only public pseudonyms are returned, never user IDs or hidden identities.
create function public.meca_prestige_reaction_names(p_entry uuid,p_reaction text)
returns jsonb language sql stable security invoker set search_path='' as $$
 with r as (
 select m.pseudo,coalesce(p.show_reactions,true) as visible
 from public.meca_prestige_feed_reactions r
 join public.meca_prestige_members m on m.user_id=r.owner_id and m.status='approved'
 join public.meca_prestige_feed_entries e on e.id=r.entry_id and e.status='published' and e.parent_id is null
 join public.meca_prestige_members author on author.user_id=e.owner_id and author.status='approved'
 left join public.meca_prestige_community_preferences p on p.owner_id=r.owner_id
 where r.entry_id=p_entry and r.reaction=p_reaction and p_reaction in ('like','love','bravo','wow')
 )
 select jsonb_build_object('total',(select count(*) from r),'anonymous',(select count(*) from r where not visible),
 'names',coalesce((select jsonb_agg(x.pseudo order by x.pseudo) from (select pseudo from r where visible order by pseudo limit 200) x),'[]'::jsonb));
$$;
revoke all on function public.meca_prestige_save_community_preferences(uuid,boolean,boolean),public.meca_prestige_mark_guide_seen(uuid,text),public.meca_prestige_reaction_names(uuid,text) from public,anon,authenticated;
grant execute on function public.meca_prestige_save_community_preferences(uuid,boolean,boolean),public.meca_prestige_mark_guide_seen(uuid,text),public.meca_prestige_reaction_names(uuid,text) to service_role;
