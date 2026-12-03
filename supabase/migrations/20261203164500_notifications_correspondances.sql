alter table public.meca_clients_passifs
 add column if not exists correspondance_revision int not null default 0,
 add column if not exists correspondance_lue_revision int not null default 0,
 add column if not exists correspondance_urls text[] not null default '{}'::text[];

-- Only safe listing URLs emitted by the exact-match engine are persisted in pistes.
-- Keep known URLs across no-result refreshes so a reappearing listing does not re-alert.
create or replace function public.meca_passif_nouvelles_correspondances() returns trigger
language plpgsql set search_path='' as $$
declare arrivals text[];
begin
 if new.statut not in ('veille','contacte') or (new.expire_le is not null and new.expire_le<=now())
  or jsonb_typeof(new.pistes) is distinct from 'array' then return new; end if;
 select coalesce(array_agg(distinct x.url),'{}'::text[]) into arrivals
 from (
  select regexp_replace(item->>'url','#.*$','') as url from jsonb_array_elements(new.pistes) j(item)
  where item->>'etoiles' in ('4','5') and item->>'url' ~ '^https://[^/?#[:space:]]+/'
  and length(item->>'url') <= 2048
 ) x where x.url <> all(old.correspondance_urls);
 if cardinality(arrivals)=0 then return new;end if;
 new.correspondance_revision:=old.correspondance_revision+1;
 new.correspondance_urls:=old.correspondance_urls||arrivals;
 return new;
end $$;
revoke all on function public.meca_passif_nouvelles_correspondances() from public,anon,authenticated;
drop trigger if exists meca_passif_nouvelles_correspondances on public.meca_clients_passifs;
create trigger meca_passif_nouvelles_correspondances before update of pistes on public.meca_clients_passifs
 for each row when (old.pistes is distinct from new.pistes) execute function public.meca_passif_nouvelles_correspondances();

create or replace function public.meca_passif_badge(p_id uuid default null,p_revision int default null) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare affected uuid; observed_revision int; seen_revision int;
begin
 if auth.role() is distinct from 'service_role' then raise insufficient_privilege; end if;
 if p_id is not null then
  update public.meca_clients_passifs
  set correspondance_lue_revision=greatest(correspondance_lue_revision,least(correspondance_revision,coalesce(p_revision,correspondance_revision)))
  where id=p_id returning id,correspondance_revision,correspondance_lue_revision into affected,observed_revision,seen_revision;
  return jsonb_build_object('ok',affected is not null,'stale',coalesce(observed_revision>seen_revision,false));
 end if;
 return jsonb_build_object('ok',true,'count',(
  select count(*) from public.meca_clients_passifs
  where correspondance_revision>correspondance_lue_revision and statut in ('veille','contacte')
   and (expire_le is null or expire_le>now()) and jsonb_typeof(pistes)='array' and pistes<>'[]'::jsonb
 ));
end $$;
revoke execute on function public.meca_passif_badge(uuid,int) from public,anon,authenticated;
grant execute on function public.meca_passif_badge(uuid,int) to service_role;
