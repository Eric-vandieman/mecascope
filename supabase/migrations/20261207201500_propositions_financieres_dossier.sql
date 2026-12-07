alter table mecascope_interne.devis_courriels
 add column if not exists offre text,
 add column if not exists montant_centimes integer check(montant_centimes between 0 and 99999999);

create or replace function public.meca_devis_courriel_archive_v2(p_id uuid,p_dossier uuid,p_version int,p_sujet text,p_texte text,p_date timestamptz,p_offre text,p_montant int)
returns void language sql security definer set search_path='' as $$
 insert into mecascope_interne.devis_courriels(resend_id,dossier_id,version,sujet,contenu,accepte_le,offre,montant_centimes)
 values(p_id,p_dossier,p_version,p_sujet,p_texte,p_date,p_offre,p_montant) on conflict do nothing;
$$;
revoke all on function public.meca_devis_courriel_archive_v2(uuid,uuid,int,text,text,timestamptz,text,int) from public,anon,authenticated;
grant execute on function public.meca_devis_courriel_archive_v2(uuid,uuid,int,text,text,timestamptz,text,int) to service_role;

create or replace function public.meca_admin_propositions_dossier(p_id uuid,p_type text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare dossier uuid;
begin
 if not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 if p_type='unitaire' then
  select id into dossier from public.meca_demandes_unitaires where id=p_id and supprime_admin_le is null;
  if not found then raise exception 'Dossier indisponible';end if;
 elsif p_type='pro' then
  select id into dossier from public.meca_recherches where id=p_id;
  if not found then raise exception 'Dossier indisponible';end if;
 elsif p_type='passif' then
  select d.id into dossier
   from public.meca_clients_passifs p left join public.meca_demandes_unitaires d on d.id=p.dossier_id and d.supprime_admin_le is null
   where p.id=p_id and (p.dossier_id is null or coalesce(p.origine_dossier,'unitaire')<>'unitaire' or d.id is not null);
  if not found then raise exception 'Dossier indisponible';end if;
 else
  raise exception 'Type de dossier invalide';
 end if;
 return jsonb_build_object('propositions',coalesce((
  with passifs as (
   select p.* from public.meca_clients_passifs p
   where case when p_type='passif' then p.id=p_id
   when p_type='unitaire' then p.dossier_id=dossier and coalesce(p.origine_dossier,'unitaire')='unitaire'
   else p.dossier_id=dossier and p.origine_dossier in ('pro','professionnel') end
  ), lignes as (
   select 'devis'::text as type,q.accepte_le as envoye_le,
    coalesce(q.offre,h.offre,case when coalesce(d.devis_version,1)=q.version then d.offre end) as formule,
    coalesce(q.montant_centimes,h.total_centimes,case when d.devis_email_resend_id=q.resend_id::text and coalesce(d.devis_version,1)=q.version then d.devis_total_personnalise_centimes end) as montant_centimes,
    q.version, null::text as libelle, null::text as statut
   from mecascope_interne.devis_courriels q join public.meca_demandes_unitaires d on d.id=q.dossier_id
   left join public.meca_devis_historique h on h.dossier_id=q.dossier_id and h.version=q.version
   where q.dossier_id=dossier and p_type<>'pro'
   union all
   select 'devis',d.devis_email_envoye_le,d.offre,d.devis_total_personnalise_centimes,coalesce(d.devis_version,1),null,null
   from public.meca_demandes_unitaires d where d.id=dossier and p_type<>'pro' and d.devis_email_envoye_le is not null
    and nullif(trim(d.proposition_texte),'') is not null
    and not exists(select 1 from mecascope_interne.devis_courriels q where q.dossier_id=d.id and (q.resend_id::text=d.devis_email_resend_id or q.accepte_le=d.devis_email_envoye_le))
   union all
   select 'passif',case when p.proposition_envoyee_le is not null and
     m.id=(select max(m0.id) from public.meca_clients_passifs_messages m0 where m0.passif_id=p.id and m0.type='offre' and m0.resend_id is not null)
    then p.proposition_envoyee_le else m.envoye_le end,null,790,null,null,
    case when p.paiement_confirme_le is not null then 'paye' else null end
   from passifs p join public.meca_clients_passifs_messages m on m.passif_id=p.id
   where m.type='offre' and m.resend_id is not null
   union all
   select 'passif',p.proposition_envoyee_le,null,790,null,null,case when p.paiement_confirme_le is not null then 'paye' else null end
   from passifs p where p.proposition_envoyee_le is not null
    and not exists(select 1 from public.meca_clients_passifs_messages m where m.passif_id=p.id and m.type='offre' and m.resend_id is not null)
   union all
   select 'facture',f.envoye_le,null,f.montant_centimes,null,f.libelle,f.statut
   from public.meca_factures_directes f where f.dossier_id=dossier and p_type<>'pro' and f.envoye_le is not null
  ) select jsonb_agg(to_jsonb(l) order by l.envoye_le desc,l.type) from lignes l
 ),'[]'::jsonb));
end $$;
revoke all on function public.meca_admin_propositions_dossier(uuid,text) from public,anon;
grant execute on function public.meca_admin_propositions_dossier(uuid,text) to authenticated;
