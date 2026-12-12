-- Only the signed provider journal may yield an exact delivery/opening time.
create or replace function public.meca_service_devis_evenements(p_dossier uuid,p_resend text)
returns jsonb language sql stable security definer set search_path='' as $$
 select mecascope_interne.meca_courriel_evenements(d.devis_email_resend_id)
 from public.meca_demandes_unitaires d
 where d.id=p_dossier and d.devis_email_resend_id=p_resend and d.supprime_admin_le is null;
$$;
revoke all on function public.meca_service_devis_evenements(uuid,text) from public,anon,authenticated;
grant execute on function public.meca_service_devis_evenements(uuid,text) to service_role;

-- L’historique s’appuie aussi exclusivement sur les événements horodatés.
create or replace function public.meca_admin_messages(p_dossier uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 if not exists(select 1 from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null) then raise exception 'Dossier inconnu';end if;
 return jsonb_build_object(
 'dossier',(select jsonb_build_object('id',id,'reference',reference,'contact',contact,'email',email,'statut',statut,'cloture_admin_le',cloture_admin_le) from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null),
 'messages',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'auteur',auteur,'contenu',contenu,'cree_le',cree_le,'canal',canal_dossier,
 'courriel_accepte_le',courriel_accepte_le,'courriel_non_confirme',courriel_non_confirme,'evenements',mecascope_interne.meca_courriel_evenements(courriel_resend_id)) order by cree_le,id),'[]'::jsonb)
 from public.meca_messages_dossiers where dossier_id=p_dossier),
 'devis',(select coalesce(jsonb_agg(jsonb_build_object('sujet',q.sujet,'contenu',q.contenu,'version',q.version,'courriel_accepte_le',q.accepte_le,'evenements',
 mecascope_interne.meca_courriel_evenements(q.resend_id::text))
 order by q.accepte_le desc,q.resend_id),'[]'::jsonb)
 from mecascope_interne.devis_courriels q join public.meca_demandes_unitaires d on d.id=q.dossier_id where q.dossier_id=p_dossier),
 'resultat',(select to_jsonb(r) from public.meca_resultats_fournisseurs r where dossier_id=p_dossier));
end $$;
