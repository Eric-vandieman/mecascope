-- Serialize final votes with monthly closure without serializing votes against one another.
create or replace function public.meca_prestige_game_score_legacy() returns trigger language plpgsql security invoker set search_path='' as $$
declare stamp timestamptz;
begin
 perform pg_catalog.pg_advisory_xact_lock_shared(831942, (date_trunc('month',new.day::timestamp)::date-date '2000-01-01'));
 stamp := clock_timestamp();
 if new.day <> (stamp at time zone 'Europe/Paris')::date then raise exception 'Challenge closed'; end if;
 new.created_at := stamp;
 if new.points is null then
 new.points := case when new.kind in ('mystery','mechanics','chronology','detective') and new.choice=mod(mod((new.day-date '2026-12-19')+case new.kind when 'mystery' then 0 when 'mechanics' then 1 when 'chronology' then 2 else 3 end,3)+3,3) then 10 else 0 end;
 end if;
 return new;
end $$;

create or replace function public.meca_prestige_game_close()
returns table(month date,owner_id uuid,points integer,claimed boolean) language plpgsql security invoker set search_path='' as $$
declare current_month date := date_trunc('month',clock_timestamp() at time zone 'Europe/Paris')::date; previous_month date := (current_month-interval '1 month')::date;
begin
 if not exists(select 1 from public.meca_prestige_game_awards a where a.month=previous_month) then
  -- Wait for any vote accepted before midnight to commit; reject late votes after the boundary.
  perform pg_catalog.pg_advisory_xact_lock(831942, previous_month-date '2000-01-01');
  insert into public.meca_prestige_game_awards(month,owner_id,points)
  select previous_month,r.owner_id,r.points::integer from public.meca_prestige_game_ranking(previous_month) r where r.rank=1
  on conflict on constraint meca_prestige_game_awards_pkey do nothing;
 end if;
 return query select a.month,a.owner_id,a.points,a.claimed_at is not null from public.meca_prestige_game_awards a order by a.month desc;
end $$;
revoke all on function public.meca_prestige_game_close() from public,anon,authenticated;
grant execute on function public.meca_prestige_game_close() to service_role;

-- The installed cron scheduler runs in GMT. 22:00 UTC in summer and 23:00 UTC
-- in winter are local midnight in Paris. The minute-after retries are idempotent.
select cron.schedule('mecascope-paddock-cloture','0,1 22,23 * * *',
  'select count(*) from public.meca_prestige_game_close()');
