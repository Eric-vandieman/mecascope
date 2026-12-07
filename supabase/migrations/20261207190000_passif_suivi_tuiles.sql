alter table public.meca_clients_passifs
 add column if not exists suivi_cloture_le timestamptz,
 add column if not exists offre_signalee_envoyee_le timestamptz,
 add column if not exists offre_acceptee_le timestamptz;

create or replace function public.meca_passif_dossiers_clotures(p_ids uuid[])
returns uuid[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(p.id), '{}'::uuid[])
 from public.meca_clients_passifs p
 where auth.role()='service_role' and p.id=any(p_ids)
 and (
   (coalesce(p.origine_dossier,'unitaire')='unitaire' and exists(
     select 1 from public.meca_demandes_unitaires d where d.id=p.dossier_id
     and d.cloture_admin_le is not null and d.supprime_admin_le is null))
   or (p.origine_dossier in ('pro','professionnel') and exists(
     select 1 from public.meca_recherches r where r.id=p.dossier_id and r.cloture_admin_le is not null))
 );
$$;
revoke all on function public.meca_passif_dossiers_clotures(uuid[]) from public,anon,authenticated;
grant execute on function public.meca_passif_dossiers_clotures(uuid[]) to service_role;
