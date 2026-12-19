create table public.meca_prestige_radar_watch(
 search_id uuid primary key references public.meca_prestige_searches(id) on delete cascade,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 enabled boolean not null default true,
 last_scan timestamptz,
 created_at timestamptz not null default now()
);
create table public.meca_prestige_radar_matches(
 id uuid primary key default gen_random_uuid(),
 search_id uuid not null references public.meca_prestige_searches(id) on delete cascade,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 revision text not null,
 source_url text not null,
 source_key text not null,
 evidence jsonb not null default '{}'::jsonb,
 status text not null default 'detected' check(status in ('detected','requested','contacted','dismissed')),
 checked_at timestamptz not null default now(),
 unique(search_id,revision,source_key)
);
create table public.meca_prestige_inbox(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 direction text not null check(direction in ('to_member','to_admin')),
 kind text not null check(kind in ('message','radar','radar_request','care','gazette','offer')),
 body text not null check(length(body) between 1 and 3000),
 related_id uuid,
 event_key text unique,
 read_at timestamptz,
 created_at timestamptz not null default now()
);
create index meca_prestige_inbox_owner_created on public.meca_prestige_inbox(owner_id,created_at desc);
create index meca_prestige_inbox_unread on public.meca_prestige_inbox(direction,owner_id) where read_at is null;
create table public.meca_prestige_editorial(
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('gazette','offer')),
 title text not null check(length(title) between 1 and 160),
 body text not null check(length(body) between 1 and 6000),
 status text not null default 'draft' check(status in ('draft','published','closed')),
 edition text,
 expires_at date,
 created_at timestamptz not null default now(),
 published_at timestamptz,
 unique(kind,edition)
);
do $$ declare t text;begin foreach t in array array['radar_watch','radar_matches','inbox','editorial'] loop
 execute format('alter table public.meca_prestige_%I enable row level security',t);
 execute format('revoke all on public.meca_prestige_%I from public, anon, authenticated',t);
 execute format('grant select,insert,update on public.meca_prestige_%I to service_role',t);
end loop;end $$;

create function public.meca_prestige_radar_record(p_search uuid,p_revision text,p_url text,p_key text,p_evidence jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare q public.meca_prestige_searches%rowtype; mid uuid;
begin
 select s.* into q from public.meca_prestige_searches s join public.meca_prestige_radar_watch w on w.search_id=s.id and w.owner_id=s.owner_id
 join public.meca_prestige_members m on m.user_id=s.owner_id
 where s.id=p_search and w.enabled and m.status='approved' and s.status<>'withdrawn' and s.details->>'priority' in ('future','dream') and s.details->>'match_eligible_since'=p_revision for update of s;
 if not found then return false;end if;
 insert into public.meca_prestige_radar_matches(search_id,owner_id,revision,source_url,source_key,evidence)
 values(q.id,q.owner_id,p_revision,p_url,p_key,p_evidence) on conflict(search_id,revision,source_key) do nothing returning id into mid;
 if mid is null then return false;end if;
 insert into public.meca_prestige_inbox(owner_id,direction,kind,body,related_id,event_key)
 values(q.owner_id,'to_member','radar','Céleda a repéré une correspondance avec votre projet automobile. Éric doit vérifier la disponibilité et les critères avant toute proposition.',mid,'radar:'||mid::text);
 return true;
end $$;

create function public.meca_prestige_radar_request(p_owner uuid,p_match uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare r public.meca_prestige_radar_matches%rowtype;
begin
 select a.* into r from public.meca_prestige_radar_matches a join public.meca_prestige_searches s on s.id=a.search_id and s.owner_id=a.owner_id
 join public.meca_prestige_radar_watch w on w.search_id=s.id and w.owner_id=p_owner
 where a.id=p_match and a.owner_id=p_owner and w.enabled and s.status<>'withdrawn' and s.details->>'priority' in ('future','dream') and a.revision=s.details->>'match_eligible_since' and a.status in ('detected','requested','contacted') and (a.status<>'detected' or a.checked_at>now()-interval '30 days') for update of a;
 if not found then return false;end if;
 if r.status<>'detected' then return true;end if;
 update public.meca_prestige_radar_matches set status='requested' where id=r.id;
 insert into public.meca_prestige_inbox(owner_id,direction,kind,body,related_id,event_key)
 values(p_owner,'to_admin','radar_request','Je souhaite qu’Éric examine cette correspondance Radar Prestige et me propose une mise en relation.',r.id,'request:'||r.id::text);
 return true;
end $$;

create function public.meca_prestige_editorial_notify(p_id uuid)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 insert into public.meca_prestige_inbox(owner_id,direction,kind,body,related_id,event_key)
 select m.user_id,'to_member',e.kind,case e.kind when 'gazette' then 'La Gazette Prestige : une nouvelle édition est disponible.' else 'Une nouvelle offre confidentielle du Cercle est disponible.' end,e.id,'editorial:'||e.id::text||':'||m.user_id::text
 from public.meca_prestige_editorial e cross join public.meca_prestige_members m
 where e.id=p_id and e.status='published' and m.status='approved'
 on conflict(event_key) do nothing;
 get diagnostics n = row_count; return n;
end $$;
revoke all on function public.meca_prestige_radar_record(uuid,text,text,text,jsonb),public.meca_prestige_radar_request(uuid,uuid),public.meca_prestige_editorial_notify(uuid) from public,anon,authenticated;
grant execute on function public.meca_prestige_radar_record(uuid,text,text,text,jsonb),public.meca_prestige_radar_request(uuid,uuid),public.meca_prestige_editorial_notify(uuid) to service_role;
