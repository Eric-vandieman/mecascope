-- Metadata/bytes for a previously authenticated client, through the trusted server only.
create function public.meca_service_liste_fichiers_conversation(p_dossier uuid)
returns table(id uuid, nom text, mime text, taille integer, cree_le timestamptz)
language sql stable security definer set search_path to '' as $$
 select p.id,p.nom,p.mime,octet_length(p.contenu),m.cree_le
 from mecascope_interne.pieces_jointes_messages p join public.meca_messages_dossiers m on m.id=p.message_id
 join public.meca_demandes_unitaires d on d.id=m.dossier_id
 where d.id=p_dossier and d.supprime_admin_le is null
 order by m.cree_le,m.id,p.position
$$;

create function public.meca_service_fichier_conversation(p_dossier uuid,p_fichier uuid)
returns table(nom text, mime text, contenu text)
language sql stable security definer set search_path to '' as $$
 select p.nom,p.mime,replace(encode(p.contenu,'base64'),chr(10),'')
 from mecascope_interne.pieces_jointes_messages p join public.meca_messages_dossiers m on m.id=p.message_id
 join public.meca_demandes_unitaires d on d.id=m.dossier_id
 where d.id=p_dossier and d.supprime_admin_le is null and p.id=p_fichier
$$;

revoke all on function public.meca_service_liste_fichiers_conversation(uuid),public.meca_service_fichier_conversation(uuid,uuid) from public,anon,authenticated;
grant execute on function public.meca_service_liste_fichiers_conversation(uuid),public.meca_service_fichier_conversation(uuid,uuid) to service_role;
