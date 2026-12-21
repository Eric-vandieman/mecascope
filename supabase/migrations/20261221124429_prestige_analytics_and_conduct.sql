create table public.meca_prestige_analytics_preferences (
 owner_id uuid primary key references public.meca_prestige_members(user_id) on delete cascade,
 allowed boolean not null, updated_at timestamptz not null default now(), last_counted_at timestamptz
);
create table public.meca_prestige_analytics_pages (
 day date not null, page text not null, previous_page text not null default '', views bigint not null default 0,
 primary key(day,page,previous_page)
);
create table public.meca_prestige_conduct_events (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 source text not null check(source in ('feed','salon')), category text not null,
 decision text not null check(decision in ('reject','concierge','market')),
 excerpt text not null check(char_length(excerpt)<=600), parent_id uuid,
 created_at timestamptz not null default now(),
 review_status text not null default 'pending' check(review_status in ('pending','confirmed','dismissed','contacted')),
 review_note text not null default '' check(char_length(review_note)<=1000), reviewed_at timestamptz
);
create index meca_conduct_owner_date_idx on public.meca_prestige_conduct_events(owner_id,created_at desc);
create index meca_conduct_recent_idx on public.meca_prestige_conduct_events(created_at desc);
alter table public.meca_prestige_analytics_preferences enable row level security;
alter table public.meca_prestige_analytics_pages enable row level security;
alter table public.meca_prestige_conduct_events enable row level security;
revoke all on public.meca_prestige_analytics_preferences,public.meca_prestige_analytics_pages,public.meca_prestige_conduct_events from public,anon,authenticated;
grant select,insert,update,delete on public.meca_prestige_analytics_preferences,public.meca_prestige_analytics_pages,public.meca_prestige_conduct_events to service_role;
create function public.meca_prestige_set_analytics(p_owner uuid,p_allowed boolean) returns void language sql security invoker set search_path='' as $$
 insert into public.meca_prestige_analytics_preferences(owner_id,allowed) values(p_owner,p_allowed)
 on conflict(owner_id) do update set allowed=excluded.allowed,updated_at=now(),last_counted_at=null;
$$;
create function public.meca_prestige_count_page(p_owner uuid,p_page text,p_previous text) returns boolean language plpgsql security invoker set search_path='' as $$
declare pages text[]:=array['home','concierge','privilege','feed','salon','collection','recherches','radar','marche','observatoire','garages','paddock','outils','account','actualites','experts','annuaire','partenaires','demandes'];
begin
 if not (p_page=any(pages)) or (p_previous<>'' and not(p_previous=any(pages))) then return false; end if;
 update public.meca_prestige_analytics_preferences set last_counted_at=now() where owner_id=p_owner and allowed and (last_counted_at is null or last_counted_at<now()-interval '2 seconds');
 if not found then return false; end if;
 insert into public.meca_prestige_analytics_pages(day,page,previous_page,views) values((now() at time zone 'Europe/Paris')::date,p_page,case when p_previous=p_page then '' else p_previous end,1)
 on conflict(day,page,previous_page) do update set views=public.meca_prestige_analytics_pages.views+1;
 return true;
end $$;
create function public.meca_prestige_record_conduct(p_owner uuid,p_source text,p_category text,p_decision text,p_excerpt text,p_parent uuid) returns void language plpgsql security invoker set search_path='' as $$
begin
 if (select count(*) from public.meca_prestige_conduct_events where owner_id=p_owner and created_at>now()-interval '1 hour')>=50 then return; end if;
 if exists(select 1 from public.meca_prestige_conduct_events where owner_id=p_owner and source=p_source and decision=p_decision and excerpt=p_excerpt and parent_id is not distinct from p_parent and created_at>now()-interval '10 minutes') then return; end if;
 insert into public.meca_prestige_conduct_events(owner_id,source,category,decision,excerpt,parent_id) values(p_owner,p_source,left(p_category,60),p_decision,left(p_excerpt,600),p_parent);
end $$;
create function public.meca_prestige_analytics_cleanup() returns void language sql security invoker set search_path='' as $$
 delete from public.meca_prestige_conduct_events where created_at<now()-interval '90 days';
 delete from public.meca_prestige_analytics_pages where day<(now() at time zone 'Europe/Paris')::date-180;
$$;
create function public.meca_prestige_analytics_summary(p_days integer default 30) returns jsonb language sql stable security invoker set search_path='' as $$
 with bounds as (select greatest(1,least(90,p_days)) as days),
 feed as (select owner_id,id,parent_id,status from public.meca_prestige_feed_entries,bounds where created_at>=now()-make_interval(days=>bounds.days)),
 forum as (select owner_id,parent_id,status from public.meca_prestige_posts,bounds where created_at>=now()-make_interval(days=>bounds.days)),
 activity as (select m.user_id,m.full_name,m.pseudo,m.status,
 (select count(*) from feed f where f.owner_id=m.user_id and f.parent_id is null and f.status='published') as publications,
 (select count(*) from feed f where f.owner_id=m.user_id and f.parent_id is not null and f.status='published') as comments,
 (select count(*) from forum f where f.owner_id=m.user_id and f.status='published') as forum,
 (select count(*) from public.meca_prestige_feed_reactions r join feed f on r.entry_id=f.id where f.owner_id=m.user_id and f.status='published' and r.owner_id<>m.user_id) as reactions_received,
 (select count(*) from public.meca_prestige_daily_games g,bounds where g.owner_id=m.user_id and g.day>=(now() at time zone 'Europe/Paris')::date-bounds.days+1) as games,
 (select count(*) from public.meca_prestige_feed_reports r join public.meca_prestige_feed_entries f on r.entry_id=f.id,bounds where f.owner_id=m.user_id and r.created_at>=now()-make_interval(days=>bounds.days)) as reports,
 (select count(*) from public.meca_prestige_conduct_events e,bounds where e.owner_id=m.user_id and e.decision='reject' and e.review_status='confirmed' and e.created_at>=now()-make_interval(days=>bounds.days)) as confirmed
 from public.meca_prestige_members m where m.status in ('approved','suspended')),
 pages as (select page,sum(views) as views from public.meca_prestige_analytics_pages,bounds where day>=(now() at time zone 'Europe/Paris')::date-bounds.days+1 group by page),
 transitions as (select previous_page,page,sum(views) as views from public.meca_prestige_analytics_pages,bounds where day>=(now() at time zone 'Europe/Paris')::date-bounds.days+1 and previous_page<>'' group by previous_page,page)
 select jsonb_build_object('pages',coalesce((select jsonb_agg(to_jsonb(p) order by p.views desc) from pages p),'[]'::jsonb),'transitions',coalesce((select jsonb_agg(to_jsonb(t) order by t.views desc) from transitions t),'[]'::jsonb),'members',coalesce((select jsonb_agg(to_jsonb(a) order by a.publications desc,a.comments desc) from activity a),'[]'::jsonb),'opted_in',(select count(*) from public.meca_prestige_analytics_preferences where allowed),'incidents',coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at desc) from (select * from public.meca_prestige_conduct_events,bounds where created_at>=now()-make_interval(days=>bounds.days) order by created_at desc limit 500)e),'[]'::jsonb));
$$;
revoke all on function public.meca_prestige_set_analytics(uuid,boolean),public.meca_prestige_count_page(uuid,text,text),public.meca_prestige_record_conduct(uuid,text,text,text,text,uuid),public.meca_prestige_analytics_cleanup(),public.meca_prestige_analytics_summary(integer) from public,anon,authenticated;
grant execute on function public.meca_prestige_set_analytics(uuid,boolean),public.meca_prestige_count_page(uuid,text,text),public.meca_prestige_record_conduct(uuid,text,text,text,text,uuid),public.meca_prestige_analytics_cleanup(),public.meca_prestige_analytics_summary(integer) to service_role;