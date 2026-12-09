create table mecascope_interne.pieces_jointes_messages (
 id uuid primary key default gen_random_uuid(),
 message_id uuid not null references public.meca_messages_dossiers(id) on delete cascade,
 position smallint not null check (position between 1 and 5),
 nom text not null check (length(nom) between 1 and 120 and nom !~ '[[:cntrl:]]'),
 mime text not null check (mime in ('image/jpeg','image/png','image/webp','application/pdf')),
 contenu bytea not null check (octet_length(contenu) between 1 and 3145728),
 unique(message_id,position)
);
alter table mecascope_interne.pieces_jointes_messages enable row level security;
revoke all on mecascope_interne.pieces_jointes_messages from public, anon, authenticated;

create function public.meca_admin_message_avec_fichiers(p_dossier uuid,p_contenu text,p_fichiers jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare msg uuid; fichier jsonb; position smallint:=0; cumul integer:=0; octets bytea;
begin
 if auth.uid() is null or not (
  exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
  or exists(select 1 from public.meca_admins where user_id=auth.uid())
 ) then raise insufficient_privilege; end if;
 if jsonb_typeof(p_fichiers) is distinct from 'array' or jsonb_array_length(p_fichiers) not between 1 and 5 then raise exception 'Pièces jointes invalides';end if;
 perform 1 from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null
  and statut not in ('echec','solde_paye','refuse') and nullif(btrim(email),'') is not null for update;
 if not found then raise exception 'Dossier indisponible pour cet envoi';end if;
 msg:=public.meca_admin_message_qualification(p_dossier,p_contenu);
 for fichier in select value from jsonb_array_elements(p_fichiers) loop
  if coalesce(length(fichier->>'content'),0) not between 4 and 4194304 then raise exception 'Taille invalide';end if;
  octets:=decode(fichier->>'content','base64');
  cumul:=cumul+octet_length(octets);
  if cumul>3145728 then raise exception '3 Mo maximum';end if;
  position:=position+1;
  insert into mecascope_interne.pieces_jointes_messages(message_id,position,nom,mime,contenu)
   values(msg,position,fichier->>'name',fichier->>'type',octets);
 end loop;
 return msg;
end $$;

create function public.meca_admin_messages_avec_fichiers(p_dossier uuid)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare dossier jsonb;
begin
 -- This RPC checks the administrator and rejects deleted or unknown dossiers before the join.
 dossier:=public.meca_admin_messages(p_dossier);
 return jsonb_set(dossier,'{messages}',(select coalesce(jsonb_agg(x.val || jsonb_build_object('fichiers',
  (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nom',p.nom,'mime',p.mime,'taille',octet_length(p.contenu)) order by p.position),'[]')
   from mecascope_interne.pieces_jointes_messages p where p.message_id=(x.val->>'id')::uuid)) order by x.ord),'[]')
  from jsonb_array_elements(dossier->'messages') with ordinality as x(val,ord)));
end $$;

create function public.meca_admin_telecharger_piece_jointe(p_dossier uuid,p_fichier uuid)
returns table(nom text, mime text, contenu text) language plpgsql stable security definer set search_path to '' as $$
begin
 if auth.uid() is null or not (
  exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
  or exists(select 1 from public.meca_admins where user_id=auth.uid())
 ) then raise insufficient_privilege;end if;
 return query select p.nom,p.mime,replace(encode(p.contenu,'base64'),chr(10),'')
  from mecascope_interne.pieces_jointes_messages p join public.meca_messages_dossiers m on m.id=p.message_id
  join public.meca_demandes_unitaires d on d.id=m.dossier_id
  where d.id=p_dossier and d.supprime_admin_le is null and p.id=p_fichier;
end $$;

create function public.meca_service_pieces_jointes_message(p_dossier uuid,p_message uuid)
returns table(nom text,mime text,contenu text) language sql stable security definer set search_path to '' as $$
 select p.nom,p.mime,replace(encode(p.contenu,'base64'),chr(10),'')
 from mecascope_interne.pieces_jointes_messages p join public.meca_messages_dossiers m on m.id=p.message_id
 join public.meca_demandes_unitaires d on d.id=m.dossier_id
 where d.id=p_dossier and d.supprime_admin_le is null and m.id=p_message and m.auteur='administrateur'
 order by p.position
$$;

revoke all on function public.meca_admin_message_avec_fichiers(uuid,text,jsonb),public.meca_admin_messages_avec_fichiers(uuid),public.meca_admin_telecharger_piece_jointe(uuid,uuid) from public,anon,authenticated;
grant execute on function public.meca_admin_message_avec_fichiers(uuid,text,jsonb),public.meca_admin_messages_avec_fichiers(uuid),public.meca_admin_telecharger_piece_jointe(uuid,uuid) to authenticated;
revoke all on function public.meca_service_pieces_jointes_message(uuid,uuid) from public,anon,authenticated;
grant execute on function public.meca_service_pieces_jointes_message(uuid,uuid) to service_role;
