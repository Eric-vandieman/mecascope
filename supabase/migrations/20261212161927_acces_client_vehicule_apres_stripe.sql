create table public.meca_vehicle_access_tickets(
 dossier_id uuid primary key references public.meca_demandes_unitaires(id) on delete cascade,
 nonce uuid not null unique default gen_random_uuid(),
 generated_at timestamptz not null default now(), expires_at timestamptz not null default (now()+interval '24 hours'),
 sent_at timestamptz, consumed_at timestamptz, redeem_lock timestamptz, resends int not null default 0,
 check(expires_at>generated_at)
);
alter table public.meca_vehicle_access_tickets enable row level security;
revoke all on public.meca_vehicle_access_tickets from public,anon,authenticated;
grant select,insert,update on public.meca_vehicle_access_tickets to service_role;
create function public.meca_service_vehicle_access_ticket(p_dossier uuid,p_resend boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare t public.meca_vehicle_access_tickets%rowtype;
begin
 perform 1 from public.meca_demandes_unitaires d where d.id=p_dossier and d.initial_paid_at is not null
  and d.initial_session like 'cs_live_%' and d.mode_paiement='paiement_direct' and d.devis_decision='accepte'
  and d.devis_total_personnalise_centimes=7900 and d.supprime_admin_le is null
  and d.details->>'_meca_intake_kind'='vehicle' and d.details->>'_meca_devis_interactif'='true'
  and d.details->>'_meca_devis_rembourse_le' is null for update;
 if not found then return null;end if;
 select * into t from public.meca_vehicle_access_tickets where dossier_id=p_dossier for update;
 if not found then
  insert into public.meca_vehicle_access_tickets(dossier_id) values(p_dossier) returning * into t;
 elsif p_resend and t.generated_at<now()-interval '5 minutes'
  and (t.resends<5 or t.generated_at<now()-interval '24 hours')
  and (t.redeem_lock is null or t.redeem_lock<now()-interval '1 minute') then
  update public.meca_vehicle_access_tickets set nonce=gen_random_uuid(), generated_at=now(),
   expires_at=now()+interval '24 hours',sent_at=null,consumed_at=null,redeem_lock=null,
   resends=case when t.generated_at<now()-interval '24 hours' then 0 else t.resends+1 end
  where dossier_id=p_dossier returning * into t;
 end if;
 return to_jsonb(t);
end$$;
revoke all on function public.meca_service_vehicle_access_ticket(uuid,boolean) from public,anon,authenticated;
grant execute on function public.meca_service_vehicle_access_ticket(uuid,boolean) to service_role;
