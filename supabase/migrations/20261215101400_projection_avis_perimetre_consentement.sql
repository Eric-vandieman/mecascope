-- One projection for the admin preview and public display; no billing identity or private wishes.
create function mecascope_interne.projeter_avis_public(r public.meca_avis_facturation, d jsonb)
returns jsonb language sql immutable set search_path='' as $f$
 select jsonb_build_object(
  'name',case when first_name !~ '^[[:alpha:]À-ÿ-]+$' then 'Client Mécascope'
   else first_name||case when length(first_name)=1 then '.' else '' end||
    case when initial ~ '^[[:alpha:]À-ÿ]$' then ' '||upper(initial)||'.' else '' end end,
  'comment',r.commentaire,
  'category',coalesce(d->>'_meca_intake_kind','part'),
  'quality',case when expanded then r.qualite end,
  'relation',case when expanded then r.relation end,
  'recommendation',case when expanded then r.recommander end,
  'piece',case when coalesce(d->>'_meca_intake_kind','part')='part' then
    case lower(btrim(d->>'part'))
     when 'boîte auto' then 'Boîte de vitesses automatique'
     when 'boîte automatique' then 'Boîte de vitesses automatique'
     when 'boîte de vitesses automatique' then 'Boîte de vitesses automatique'
     when 'boîte manuelle' then 'Boîte de vitesses manuelle'
     when 'moteur' then 'Moteur'
     when 'radiateur' then 'Radiateur'
     when 'embrayage' then 'Embrayage'
     when 'alternateur' then 'Alternateur'
     when 'démarreur' then 'Démarreur'
    end end,
  'vehicle',case when length(trim(d->>'brand')) between 2 and 24 and length(trim(d->>'model')) between 1 and 28
   and trim(d->>'brand') ~ '^[[:alpha:]À-ÿ][-[:alpha:]À-ÿ ]+$' and trim(d->>'model') ~ '^[[:alnum:]À-ÿ][-[:alnum:]À-ÿ .]*$'
   and mecascope_interne.avis_texte_publicable(trim(d->>'brand')||' '||trim(d->>'model'))
   then trim(d->>'brand')||' '||trim(d->>'model') end
 )
 from (select split_part(btrim(r.prenom_public),' ',1) first_name,btrim(r.initiale_publique) initial,
  r.accord_version='mecascope-avis-2026-12-15-v2' expanded) x;
$f$;
revoke all on function mecascope_interne.projeter_avis_public(public.meca_avis_facturation,jsonb) from public,anon,authenticated;

create or replace function public.meca_admin_publication_avis(p_id uuid,p_operation text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare a record; pub boolean; ok boolean; blocked boolean;
begin
 if not public.meca_push_is_admin() then raise insufficient_privilege;end if;
 if p_operation is null or p_operation not in ('preview','publish','unpublish') then raise invalid_parameter_value;end if;
 select r.accord_publication,r.commentaire,mecascope_interne.projeter_avis_public(r,d.details) as projection,
 case when coalesce(d.details->>'_meca_intake_kind','part') in ('part','vehicle') then coalesce(d.details->>'_meca_intake_kind','part') end categorie
 into a from public.meca_avis_facturation r join public.meca_demandes_unitaires d on d.id=r.dossier_id
 where r.dossier_id=p_id and d.supprime_admin_le is null for update of r;
 if not found then return jsonb_build_object('authorized',false,'published',false,'blocked',false,'preview',null);end if;
 ok:=a.accord_publication and a.categorie is not null;
 blocked:=ok and not mecascope_interne.avis_texte_publicable(a.commentaire);
 if p_operation='unpublish' then
  update mecascope_interne.publications_avis_client set retire_le=now(),retire_par=auth.uid() where dossier_id=p_id and retire_le is null;
 elsif p_operation='publish' and ok and not blocked then
  insert into mecascope_interne.publications_avis_client(dossier_id,publie_par) values(p_id,auth.uid())
  on conflict(dossier_id) do update set publie_le=now(),publie_par=excluded.publie_par,retire_le=null,retire_par=null
  where mecascope_interne.publications_avis_client.retire_le is not null;
 end if;
 select exists(select 1 from mecascope_interne.publications_avis_client p where p.dossier_id=p_id and p.retire_le is null) into pub;
 return jsonb_build_object('authorized',ok,'published',pub and ok and not blocked,'blocked',blocked,
  'preview',case when ok and not blocked then a.projection else null end);
end
$f$;
revoke all on function public.meca_admin_publication_avis(uuid,text) from public,anon,authenticated;
grant execute on function public.meca_admin_publication_avis(uuid,text) to authenticated;

create or replace function public.meca_avis_publics(p_categorie text)
returns jsonb language sql stable security definer set search_path='' as $f$
 select coalesce(jsonb_agg(projection||jsonb_build_object('date',date_avis,'publishedDate',date_publication,'serviceDate',date_prestation) order by publie_le desc),'[]'::jsonb)
 from (
  select mecascope_interne.projeter_avis_public(r,d.details) projection, to_char(r.recu_le at time zone 'Europe/Paris','YYYY-MM-DD') date_avis,
   to_char(p.publie_le at time zone 'Europe/Paris','YYYY-MM-DD') date_publication,
   case when f.document_data->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then f.document_data->>'date' end date_prestation,
   p.publie_le
  from mecascope_interne.publications_avis_client p
  join public.meca_avis_facturation r on r.dossier_id=p.dossier_id
  join public.meca_factures_directes f on f.id=r.facture_id and f.dossier_id=r.dossier_id
  join public.meca_demandes_unitaires d on d.id=p.dossier_id
  where p.retire_le is null and d.supprime_admin_le is null and r.accord_publication
   and mecascope_interne.avis_texte_publicable(r.commentaire)
   and p_categorie in ('part','vehicle') and p_categorie=coalesce(d.details->>'_meca_intake_kind','part')
  order by p.publie_le desc limit 12
 ) s;
$f$;
revoke all on function public.meca_avis_publics(text) from public,anon,authenticated;
grant execute on function public.meca_avis_publics(text) to anon,authenticated,service_role;
