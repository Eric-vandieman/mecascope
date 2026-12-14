alter table public.meca_factures_directes
 add column if not exists paiement_resend_id uuid;

-- Read only invoice messages from the validated dossier, never an arbitrary provider ID.
create or replace function public.meca_service_factures_courriels(p_dossier uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(f.id::text, jsonb_build_object(
  'payment',case when f.envoye_le is not null and f.paiement_resend_id is not null then
   jsonb_build_object('acceptedAt',f.envoye_le,'events',mecascope_interne.meca_courriel_evenements(f.paiement_resend_id::text)) end,
  'receipt',case when f.pdf_envoye_le is not null and f.pdf_resend_id ~* '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
   jsonb_build_object('acceptedAt',f.pdf_envoye_le,'events',mecascope_interne.meca_courriel_evenements(f.pdf_resend_id)) end
 )), '{}'::jsonb)
 from (
  select i.id,i.envoye_le,i.paiement_resend_id,i.pdf_envoye_le,i.pdf_resend_id
  from public.meca_factures_directes i join public.meca_demandes_unitaires d on d.id=i.dossier_id
  where i.dossier_id=p_dossier and d.supprime_admin_le is null
  order by i.cree_le desc limit 30
 ) f;
$$;
revoke all on function public.meca_service_factures_courriels(uuid) from public,anon,authenticated;
grant execute on function public.meca_service_factures_courriels(uuid) to service_role;
