-- Client-only confirmed opt-in. Dedicated schema table: no dossier/checkout/statistics side effects.
create table public.meca_alertes_pieces (
 id uuid primary key default gen_random_uuid(),
 email text not null check(length(email) between 5 and 254),
 fingerprint text not null unique check(fingerprint ~ '^[0-9a-f]{64}$'),
 reseau_hash text not null check(reseau_hash ~ '^[0-9a-f]{64}$'),
 criteres jsonb not null check(jsonb_typeof(criteres)='object' and octet_length(criteres::text)<4000),
 statut text not null default 'attente' check(statut in ('attente','active','envoi','notifiee')),
 cree_le timestamptz not null default now(),
 mail_confirmation_le timestamptz not null default now(),
 confirme_le timestamptz,
 expire_le timestamptz not null default now()+interval '24 hours',
 suivant_le timestamptz not null default now(),
 envoi_le timestamptz
);
alter table public.meca_alertes_pieces enable row level security;
revoke all on table public.meca_alertes_pieces from public, anon, authenticated;
grant select,insert,update,delete on table public.meca_alertes_pieces to service_role;
create index meca_alertes_pieces_dues on public.meca_alertes_pieces(suivant_le) where statut='active';
create index meca_alertes_pieces_network on public.meca_alertes_pieces(reseau_hash,cree_le);
create index meca_alertes_pieces_email on public.meca_alertes_pieces(email,cree_le);

create function public.meca_piece_alert_register(p_email text,p_hash text,p_network text,p_criteria jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare previous public.meca_alertes_pieces%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(939438);
 delete from public.meca_alertes_pieces where expire_le<=now();
 select * into previous from public.meca_alertes_pieces where fingerprint=p_hash;
 if previous.id is not null then
  if previous.statut='attente' and previous.mail_confirmation_le<now()-interval '6 hours' then
   update public.meca_alertes_pieces set mail_confirmation_le=now()
    where id=previous.id returning * into previous;
   return jsonb_build_object('id',previous.id,'sent',extract(epoch from previous.mail_confirmation_le)::bigint);
  end if;
  return '{}'::jsonb;
 end if;
 if (select count(*) from public.meca_alertes_pieces where reseau_hash=p_network
     and cree_le>now()-interval '24 hours')>=4
 or (select count(*) from public.meca_alertes_pieces where email=p_email
     and cree_le>now()-interval '24 hours')>=2 then return '{}'::jsonb;end if;
 if (select count(*) from public.meca_alertes_pieces where statut='attente')>=24
 then return jsonb_build_object('capacity',true);end if;
 insert into public.meca_alertes_pieces(email,fingerprint,reseau_hash,criteres)
 values(p_email,p_hash,p_network,p_criteria) returning * into previous;
 return jsonb_build_object('id',previous.id,'sent',extract(epoch from previous.mail_confirmation_le)::bigint);
end $$;

create function public.meca_piece_alert_confirm(p_id uuid)
returns text language plpgsql set search_path='' as $$
declare s text;
begin
 perform pg_catalog.pg_advisory_xact_lock(939438);
 select statut into s from public.meca_alertes_pieces where id=p_id and expire_le>now() for update;
 if s in ('active','envoi','notifiee') then return 'ok'; end if;
 if s is distinct from 'attente' then return 'invalid';end if;
 if (select count(*) from public.meca_alertes_pieces where statut in ('active','envoi') and expire_le>now())>=6
 then return 'capacity'; end if;
 update public.meca_alertes_pieces set statut='active',confirme_le=now(),
 expire_le=now()+interval '30 days',suivant_le=now() where id=p_id;
 return 'ok';
end $$;

create function public.meca_piece_alert_claim()
returns setof public.meca_alertes_pieces language plpgsql set search_path='' as $$
declare tick timestamptz:=now();
begin
 delete from public.meca_alertes_pieces where expire_le<=tick;
 return query with chosen as (
  select a.id from public.meca_alertes_pieces a where a.statut='active'
   and a.suivant_le<=tick and a.expire_le>tick
  order by a.suivant_le,a.id limit 6 for update skip locked
 )
 update public.meca_alertes_pieces a set suivant_le=tick+interval '23 hours'
 from chosen where a.id=chosen.id returning a.*;
end $$;

revoke all on function public.meca_piece_alert_register(text,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.meca_piece_alert_confirm(uuid) from public,anon,authenticated;
revoke all on function public.meca_piece_alert_claim() from public,anon,authenticated;
grant execute on function public.meca_piece_alert_register(text,text,text,jsonb) to service_role;
grant execute on function public.meca_piece_alert_confirm(uuid) to service_role;
grant execute on function public.meca_piece_alert_claim() to service_role;
