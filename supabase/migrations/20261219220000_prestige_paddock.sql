alter table public.meca_prestige_daily_games drop constraint if exists meca_prestige_daily_games_kind_check;
alter table public.meca_prestige_daily_games add constraint meca_prestige_daily_games_kind_check check (kind in ('duel','mystery','mechanics','chronology','detective','engines','brands','circuit','lexique','design'));
alter table public.meca_prestige_daily_games add column if not exists points smallint;
-- The original four quizzes placed their correct answer at (day offset + quiz offset) mod 3.
update public.meca_prestige_daily_games set points=case
 when kind='duel' then 0
 when kind in ('mystery','mechanics','chronology','detective') and choice=mod(mod((day-date '2026-12-19')+case kind when 'mystery' then 0 when 'mechanics' then 1 when 'chronology' then 2 else 3 end,3)+3,3) then 10
 else 0 end where points is null;
-- Nullable for requests served by the preceding deployment during the release window.
-- A trigger scores those legacy writes and checks the date for all writes.
create or replace function public.meca_prestige_game_score_legacy() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.day <> (now() at time zone 'Europe/Paris')::date then raise exception 'Challenge closed'; end if;
 if new.points is null then
 new.points := case when new.kind in ('mystery','mechanics','chronology','detective') and new.choice=mod(mod((new.day-date '2026-12-19')+case new.kind when 'mystery' then 0 when 'mechanics' then 1 when 'chronology' then 2 else 3 end,3)+3,3) then 10 else 0 end;
 end if;
 return new;
end $$;
revoke all on function public.meca_prestige_game_score_legacy() from public,anon,authenticated;
grant execute on function public.meca_prestige_game_score_legacy() to service_role;
drop trigger if exists meca_prestige_game_score_legacy on public.meca_prestige_daily_games;
create trigger meca_prestige_game_score_legacy before insert on public.meca_prestige_daily_games for each row execute function public.meca_prestige_game_score_legacy();
alter table public.meca_prestige_daily_games alter column points set not null;
alter table public.meca_prestige_daily_games add constraint meca_prestige_daily_games_points_check check (points in (0,10) and (kind<>'duel' or points=0));

create table public.meca_prestige_game_awards(
 month date primary key check(extract(day from month)=1),
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 points integer not null check(points>0),
 awarded_at timestamptz not null default now(),
 claimed_at timestamptz,
 request_id uuid references public.meca_prestige_concierge(id) on delete set null
);
alter table public.meca_prestige_game_awards enable row level security;
revoke all on public.meca_prestige_game_awards from public,anon,authenticated;
grant select,insert,update on public.meca_prestige_game_awards to service_role;

create or replace function public.meca_prestige_game_ranking(p_month date)
returns table(owner_id uuid,points bigint,days bigint,rank bigint) language sql stable security invoker set search_path='' as $$
 with scores as (
 select d.owner_id,sum(d.points)::bigint as points,count(distinct d.day) filter(where d.points>0) as days,max(d.created_at) filter(where d.points>0) as attained
 from public.meca_prestige_daily_games d join public.meca_prestige_members m on m.user_id=d.owner_id
 where d.day>=p_month and d.day<(p_month+interval '1 month')::date
 and m.status='approved' and d.owner_id<>'09eef6c5-c9c9-4dad-93ba-11b9185cb1a7'::uuid
 group by d.owner_id having sum(d.points)>0
 )
 select s.owner_id,s.points,s.days,row_number() over(order by s.points desc,s.days desc,s.attained asc,s.owner_id) from scores s
 order by s.points desc,s.days desc,s.attained asc,s.owner_id
$$;
revoke all on function public.meca_prestige_game_ranking(date) from public,anon,authenticated;
grant execute on function public.meca_prestige_game_ranking(date) to service_role;

create or replace function public.meca_prestige_game_close()
returns table(month date,owner_id uuid,points integer,claimed boolean) language plpgsql security invoker set search_path='' as $$
declare current_month date := date_trunc('month',now() at time zone 'Europe/Paris')::date; previous_month date := (current_month-interval '1 month')::date;
begin
 -- Do not close while a final midnight request might still be in flight.
 if (now() at time zone 'Europe/Paris') >= current_month::timestamp + interval '5 minutes' then
 insert into public.meca_prestige_game_awards(month,owner_id,points)
 select previous_month,r.owner_id,r.points::integer from public.meca_prestige_game_ranking(previous_month) r where r.rank=1
 on conflict on constraint meca_prestige_game_awards_pkey do nothing;
 end if;
 return query select a.month,a.owner_id,a.points,a.claimed_at is not null from public.meca_prestige_game_awards a order by a.month desc;
end $$;
revoke all on function public.meca_prestige_game_close() from public,anon,authenticated;
grant execute on function public.meca_prestige_game_close() to service_role;

create or replace function public.meca_prestige_game_claim(p_owner uuid,p_month date)
returns table(request_id uuid) language plpgsql security invoker set search_path='' as $$
declare award public.meca_prestige_game_awards%rowtype; new_request uuid;
begin
 select a.* into award from public.meca_prestige_game_awards a where a.month=p_month and a.owner_id=p_owner for update;
 if not found or not exists(select 1 from public.meca_prestige_members m where m.user_id=p_owner and m.status='approved') then return; end if;
 if award.claimed_at is not null then return query select award.request_id;return;end if;
 insert into public.meca_prestige_concierge(owner_id,service,service_key,message,details,pricing)
 values(p_owner,'Récompense Paddock · '||to_char(p_month,'MM/YYYY'),'paddock_reward','Une prestation de conciergerie à convenir : organisation et marge Mécascope offertes. Les frais externes restent dus sur devis accepté.',jsonb_build_object('reward_month',p_month,'points',award.points),'{}'::jsonb)
 returning id into new_request;
 update public.meca_prestige_game_awards a set request_id=new_request,claimed_at=now() where a.month=p_month;
 return query select new_request;
end $$;
revoke all on function public.meca_prestige_game_claim(uuid,date) from public,anon,authenticated;
grant execute on function public.meca_prestige_game_claim(uuid,date) to service_role;
