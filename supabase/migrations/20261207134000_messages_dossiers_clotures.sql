-- Une clôture administrative ne ferme pas la messagerie d’un dossier.
CREATE OR REPLACE FUNCTION public.meca_admin_liste_conversations()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise exception 'Administration réservée' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(m) order by (m.non_lus>0) desc,m.dernier_message desc,m.dossier_id) from
  (select d.id as dossier_id,d.reference,d.contact,d.email,d.statut,d.cloture_admin_le,
    count(*)::int as total_messages,
    count(*) filter(where x.auteur='client' and x.lu_admin_le is null)::int as non_lus,
    max(x.cree_le) as dernier_message,
    (array_agg(left(x.contenu,220) order by x.cree_le desc,x.id desc))[1] as extrait,
    (array_agg(x.auteur order by x.cree_le desc,x.id desc))[1] as dernier_auteur
   from public.meca_messages_dossiers x join public.meca_demandes_unitaires d on d.id=x.dossier_id where d.supprime_admin_le is null
   group by d.id,d.reference,d.contact,d.email,d.statut,d.cloture_admin_le
  )m),'[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.meca_admin_messages(p_dossier uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 if not exists(select 1 from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null) then raise exception 'Dossier inconnu';end if;
 return jsonb_build_object(
  'dossier',(select jsonb_build_object('id',id,'reference',reference,'contact',contact,'email',email,'statut',statut,'cloture_admin_le',cloture_admin_le) from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null),
  'messages',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'auteur',auteur,'contenu',contenu,'cree_le',cree_le) order by cree_le,id),'[]'::jsonb) from public.meca_messages_dossiers where dossier_id=p_dossier),
  'resultat',(select to_jsonb(r) from public.meca_resultats_fournisseurs r where dossier_id=p_dossier)
 );
end $function$;
