create table mecascope_interne.publications_avis_client (
 dossier_id uuid primary key references public.meca_avis_facturation(dossier_id) on delete cascade,
 publie_le timestamptz not null default now(), publie_par uuid not null,
 retire_le timestamptz, retire_par uuid
);
alter table mecascope_interne.publications_avis_client enable row level security;
revoke all on mecascope_interne.publications_avis_client from public,anon,authenticated;

create function mecascope_interne.avis_texte_publicable(p_texte text)
returns boolean language sql immutable set search_path='' as $f$
 select length(btrim(coalesce(p_texte,'')))>0
 and p_texte !~* '(@|https?://|www\.|[A-HJ-NPR-Z0-9]{17}|\m[A-Z]{2}[ -]?[0-9]{3}[ -]?[A-Z]{2}\M|\m[0-9]{2,4}[ -]+[A-Z]{2,3}[ -]+[0-9]{2,3}\M|([0-9][ .()/+-]*){9,}|\m[0-9]{1,5}[[:space:]]+(rue|avenue|boulevard|impasse|allée|chemin|route)\M)';
$f$;
revoke all on function mecascope_interne.avis_texte_publicable(text) from public,anon,authenticated;

create function public.meca_admin_publication_avis(p_id uuid,p_operation text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare a record; pub boolean; ok boolean; blocked boolean;
begin
 if not public.meca_push_is_admin() then raise insufficient_privilege;end if;
 if p_operation is null or p_operation not in ('preview','publish','unpublish') then raise invalid_parameter_value;end if;
 select r.accord_publication,r.commentaire,case when length(btrim(r.prenom_public))>0 then split_part(btrim(r.prenom_public),' ',1) else 'Client Mécascope' end as nom,
 case when d.details->>'_meca_intake_kind'='vehicle' then 'vehicle'
      when coalesce(d.details->>'_meca_intake_kind','part')='part' then 'part' else null end as categorie
 into a from public.meca_avis_facturation r join public.meca_demandes_unitaires d on d.id=r.dossier_id
 where r.dossier_id=p_id and d.supprime_admin_le is null for update of r;
 if not found then return jsonb_build_object('authorized',false,'published',false,'blocked',false,'preview',null);end if;
 ok:=a.accord_publication and a.categorie is not null;
 blocked:=ok and not mecascope_interne.avis_texte_publicable(a.commentaire);
 if a.nom !~ '^[[:alpha:]À-ÿ-]+$' then a.nom:='Client Mécascope';end if;
 if p_operation='unpublish' then
  update mecascope_interne.publications_avis_client set retire_le=now(),retire_par=auth.uid() where dossier_id=p_id and retire_le is null;
 elsif p_operation='publish' and ok and not blocked then
  insert into mecascope_interne.publications_avis_client(dossier_id,publie_par) values(p_id,auth.uid())
  on conflict(dossier_id) do update set publie_le=now(),publie_par=excluded.publie_par,retire_le=null,retire_par=null
  where mecascope_interne.publications_avis_client.retire_le is not null;
 end if;
 select exists(select 1 from mecascope_interne.publications_avis_client p where p.dossier_id=p_id and p.retire_le is null) into pub;
 return jsonb_build_object('authorized',ok,'published',pub and ok and not blocked,'blocked',blocked,
  'preview',case when ok and not blocked then jsonb_build_object('name',a.nom,'comment',a.commentaire,'category',a.categorie) else null end);
end
$f$;
revoke all on function public.meca_admin_publication_avis(uuid,text) from public,anon,authenticated;
grant execute on function public.meca_admin_publication_avis(uuid,text) to authenticated;

create function public.meca_avis_publics(p_categorie text)
returns jsonb language sql stable security definer set search_path='' as $f$
 select coalesce(jsonb_agg(jsonb_build_object('name',nom,'comment',commentaire,'date',date_avis,'publishedDate',date_publication,'serviceDate',date_prestation) order by publie_le desc),'[]'::jsonb)
 from (
  select case when split_part(btrim(r.prenom_public),' ',1) ~ '^[[:alpha:]À-ÿ-]+$'
    then split_part(btrim(r.prenom_public),' ',1) else 'Client Mécascope' end nom,
   r.commentaire, to_char(r.recu_le at time zone 'Europe/Paris','YYYY-MM-DD') date_avis,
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
