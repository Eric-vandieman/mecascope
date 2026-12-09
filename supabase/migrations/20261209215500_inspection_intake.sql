insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('meca-inspection-prive','meca-inspection-prive',false,3145728,array['image/jpeg','image/png','image/webp','application/pdf']);

create table public.meca_inspection_fichiers (
 id uuid primary key,
 dossier_id uuid not null references public.meca_demandes_unitaires(id) on delete cascade,
 name text not null check (length(name) between 1 and 120),
 type text not null check (type in ('image/jpeg','image/png','image/webp','application/pdf')),
 size integer not null check (size between 1 and 3145728),
 cree_le timestamptz not null default now()
);
create index meca_inspection_fichiers_dossier on public.meca_inspection_fichiers(dossier_id,cree_le,id);
alter table public.meca_inspection_fichiers enable row level security;
revoke all on public.meca_inspection_fichiers from public,anon,authenticated;

create function public.meca_service_recevoir_inspection(p_dossier jsonb,p_files jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid:=(p_dossier->>'id')::uuid; v_ref text:=p_dossier->>'reference'; v_status integer;
begin
 if v_id is null or coalesce(v_ref,'')!~'^INSP-[0-9A-F]{12}$' or coalesce(p_dossier->'details'->>'_meca_intake_kind','')<>'inspection'
    or coalesce(jsonb_typeof(p_files),'')<>'array' or jsonb_array_length(p_files)>8 then
  raise check_violation using message='Demande d’inspection invalide.';
 end if;
 if (select coalesce(sum(f.size::bigint),0) from jsonb_to_recordset(p_files) as f(size integer))>3145728 then
  raise check_violation using message='Pièces jointes trop volumineuses.';
 end if;
 insert into public.meca_demandes_unitaires(id,reference,contact,email,telephone,details,statut,mode_paiement,urgent)
 values(v_id,v_ref,p_dossier->>'contact',p_dossier->>'email',p_dossier->>'telephone',p_dossier->'details','deposee','acompte_solde',false)
 on conflict(id) do nothing;
 get diagnostics v_status=row_count;
 if v_status=0 then
  return jsonb_build_object('ok',true,'created',false,'reference',v_ref);
 end if;
 insert into public.meca_inspection_fichiers(id,dossier_id,name,type,size)
 select f.id,v_id,f.name,f.type,f.size from jsonb_to_recordset(p_files) as f(id uuid,name text,type text,size integer)
 where exists(select 1 from storage.objects o where o.bucket_id='meca-inspection-prive' and
   o.name=v_id::text||'/'||f.id::text||'.'||case f.type when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' when 'application/pdf' then 'pdf' end);
 get diagnostics v_status=row_count;
 if v_status<>jsonb_array_length(p_files) then raise check_violation using message='Justificatif introuvable.'; end if;
 return jsonb_build_object('ok',true,'created',true,'reference',v_ref);
end $$;
revoke all on function public.meca_service_recevoir_inspection(jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.meca_service_recevoir_inspection(jsonb,jsonb) to service_role;

create function public.meca_service_fichiers_inspection(p_dossier uuid,p_file uuid default null)
returns table(id uuid,name text,type text,size integer) language sql stable security definer set search_path='' as $$
 select f.id,f.name,f.type,f.size from public.meca_inspection_fichiers f
 join public.meca_demandes_unitaires d on d.id=f.dossier_id
 where d.id=p_dossier and d.supprime_admin_le is null and d.details->>'_meca_intake_kind'='inspection'
   and (p_file is null or f.id=p_file)
 order by f.cree_le,f.id
$$;
revoke all on function public.meca_service_fichiers_inspection(uuid,uuid) from public,anon,authenticated;
grant execute on function public.meca_service_fichiers_inspection(uuid,uuid) to service_role;

-- Even a broader pre-existing storage read policy cannot expose these objects.
create policy meca_inspection_denier_lecture_directe
 on storage.objects as restrictive for select to anon,authenticated
 using (bucket_id<>'meca-inspection-prive');
create policy meca_inspection_denier_insertion_directe
 on storage.objects as restrictive for insert to anon,authenticated
 with check (bucket_id<>'meca-inspection-prive');
create policy meca_inspection_denier_modifications_directes
 on storage.objects as restrictive for update to anon,authenticated
 using (bucket_id<>'meca-inspection-prive') with check (bucket_id<>'meca-inspection-prive');
create policy meca_inspection_denier_suppression_directe
 on storage.objects as restrictive for delete to anon,authenticated
 using (bucket_id<>'meca-inspection-prive');

CREATE OR REPLACE FUNCTION public.meca_admin_demandes_page_intake(p_page integer DEFAULT 1, p_taille integer DEFAULT 20, p_recherche text DEFAULT ''::text, p_statut text DEFAULT 'tous'::text, p_type text DEFAULT 'tous'::text, p_kind text DEFAULT 'tous'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_page integer:=greatest(1,least(coalesce(p_page,1),100000)); v_size integer:=greatest(1,least(coalesce(p_taille,20),100)); v_result jsonb;
begin
 if auth.uid() is null or not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege using message='Administration réservée';end if;
 with unified as (
 select d.id,d.reference,d.contact,d.email,d.telephone,d.details,d.statut,d.offre,d.cree_le,d.devis_decision,d.devis_envoye_le,d.initial_paid_at,d.solde_paid_at,d.urgent,d.questions_envoyees_le,d.questions_email_accepte_le,d.questions_lien_consulte_le,d.questions_reponse_client_le,(case when d.garage_id is null then 'particulier' else 'professionnel_unitaire' end)::text as type_dossier,d.garage_id,d.cloture_admin_le,d.revision_demandee_le,jsonb_build_object('proposition_texte',d.proposition_texte,'devis_version',d.devis_version,'devis_email_resend_id',d.devis_email_resend_id,'devis_email_envoye_le',d.devis_email_envoye_le,'devis_email_delivre_le',d.devis_email_delivre_le,'devis_email_delivre_confirme',d.devis_email_delivre_confirme,'devis_email_ouverture_detectee_le',d.devis_email_ouverture_detectee_le,'devis_email_delivre_verifie_le',d.devis_email_delivre_verifie_le,'devis_page_consultee_le',d.devis_page_consultee_le,'devis_page_consultations',d.devis_page_consultations,'devis_total_personnalise_centimes',d.devis_total_personnalise_centimes,'devis_acompte_personnalise_centimes',d.devis_acompte_personnalise_centimes,'qualification_ia',d.qualification_ia,'revision_demandee_le',d.revision_demandee_le,'revision_demande_details',d.revision_demande_details,'sans_plafond_confirme',d.sans_plafond_confirme,'options_paiement_avance',d.options_paiement_avance,'express_option',d.express_option,'reservation_option',d.reservation_option) as payload
 from public.meca_demandes_unitaires d where d.supprime_admin_le is null
 union all
 select r.id,'PRO-'||left(r.id::text,8),coalesce(g.nom,g.contact,'Professionnel'),u.email,g.telephone,
 jsonb_build_object('brand',r.marque,'model',r.modele,'year',r.annee,'part',r.piece,'ref',r.reference_piece,'budget',r.budget),
 r.statut,null::text,r.cree_le,null::text,null::timestamptz,null::timestamptz,null::timestamptz,false,null::timestamptz,null::timestamptz,null::timestamptz,null::timestamptz, 'professionnel',r.garage_id,r.cloture_admin_le,null::timestamptz,'{}'::jsonb
 from public.meca_recherches r left join public.meca_garages g on g.id=r.garage_id left join auth.users u on u.id=g.owner_id
 ), filtered as (
 select * from unified
 where ((p_statut='dossiers_clotures' and cloture_admin_le is not null) or (p_statut is distinct from 'dossiers_clotures' and cloture_admin_le is null)) and (coalesce(p_type,'tous')='tous' or (type_dossier=p_type or (p_type='professionnel' and type_dossier='professionnel_unitaire')))
 and (coalesce(p_kind,'tous')='tous' or (p_kind='vehicle' and details->>'_meca_intake_kind'='vehicle') or (p_kind='inspection' and details->>'_meca_intake_kind'='inspection') or (p_kind='part' and coalesce(details->>'_meca_intake_kind','part') not in ('vehicle','inspection')))
 and (coalesce(p_statut,'tous') in ('','tous','dossiers_clotures') or (statut=p_statut and (p_statut<>'deposee' or questions_envoyees_le is null)) or (p_statut='clients_a_contacter_48h' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and (payload->>'devis_email_envoye_le') is not null and (payload->>'devis_email_envoye_le')::timestamptz<=now()-interval '48 hours' and (payload->>'devis_email_ouverture_detectee_le') is null and (payload->>'devis_page_consultee_le') is null and initial_paid_at is null and solde_paid_at is null and not exists(select 1 from public.meca_messages_dossiers msg where msg.dossier_id=unified.id and msg.auteur='client' and msg.cree_le>=(unified.payload->>'devis_email_envoye_le')::timestamptz)) or (p_statut='questions_posees' and questions_envoyees_le is not null and questions_reponse_client_le is null and statut='deposee') or ((p_statut='devis_en_attente' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null) or (p_statut='revision_demandee' and revision_demandee_le is not null)))
 and (trim(coalesce(p_recherche,''))='' or concat_ws(' ',reference,contact,email,telephone,details->>'brand',details->>'model',details->>'part',details->>'ref') ilike '%'||replace(replace(left(trim(p_recherche),120),'%','\%'),'_','\_')||'%' escape '\')
 ), pagination as (select * from filtered order by cree_le desc,id desc limit v_size offset (v_page-1)*v_size)
 select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(p)-'payload')||p.payload order by p.cree_le desc,p.id desc) from pagination p),'[]'::jsonb),'total',(select count(*) from filtered),'page',v_page,'taille',v_size,'total_pages',greatest(1,ceil((select count(*)::numeric from filtered)/v_size)::integer)) into v_result;
 return v_result;
end $function$;
REVOKE ALL ON FUNCTION public.meca_admin_demandes_page_intake(integer,integer,text,text,text,text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.meca_admin_demandes_page_intake(integer,integer,text,text,text,text) TO authenticated;

-- Series of requests actually filed; one record per dossier, not searches/visits.
CREATE OR REPLACE FUNCTION public.meca_admin_stats_demandes_types(p_jours integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare jour_fin date:=(now() at time zone 'Europe/Paris')::date;
  jour_debut date; premier_jour date:=date '2026-11-25';
begin
 if auth.uid() is null or not (
  exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid())
  or exists(select 1 from public.meca_admins where user_id=auth.uid())
 ) then raise insufficient_privilege;end if;
 if p_jours not in (7,15,30,60,90,180,365) or p_jours is null then raise exception 'Période non autorisée';end if;
 jour_debut:=greatest(jour_fin-(p_jours-1),premier_jour);
 return jsonb_build_object('depuis',premier_jour,'aujourdhui',jour_fin,'journal',coalesce((
  with entries as (
   select d.cree_le, (d.details->>'_meca_intake_kind' is not distinct from 'vehicle') as vehicule
   from public.meca_demandes_unitaires d
   where d.details->>'_meca_intake_kind' is distinct from 'inspection' and d.cree_le >= (jour_debut::timestamp at time zone 'Europe/Paris')
   and d.cree_le < ((jour_fin+1)::timestamp at time zone 'Europe/Paris')
   union all
   select p.cree_le,false
   from public.meca_recherches p
   where p.cree_le >= (jour_debut::timestamp at time zone 'Europe/Paris')
   and p.cree_le < ((jour_fin+1)::timestamp at time zone 'Europe/Paris')
  ), counts as (
   select (cree_le at time zone 'Europe/Paris')::date j,
     count(*) filter(where not vehicule) pieces,count(*) filter(where vehicule) vehicules
   from entries group by 1
  )
  select jsonb_agg(jsonb_build_object('jour',jour_debut+g.i,'demandes_pieces',coalesce(c.pieces,0),
   'demandes_vehicules',coalesce(c.vehicules,0)) order by g.i)
  from generate_series(0,jour_fin-jour_debut) g(i) left join counts c on c.j=jour_debut+g.i
 ),'[]'::jsonb));
end $function$;
REVOKE ALL ON FUNCTION public.meca_admin_stats_demandes_types(integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meca_admin_stats_demandes_types(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.meca_push_on_unitaire()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if TG_OP='INSERT' then
   if NEW.details->>'_meca_intake_kind'='vehicle' then
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'nouvelle_demande_vehicule','unitaire',NEW.id,NEW.reference,'Nouvelle demande de recherche de véhicule enregistrée');
   elsif NEW.details->>'_meca_intake_kind'='inspection' then
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'nouvelle_demande','unitaire',NEW.id,NEW.reference,'Nouvelle demande d’inspection de pré-achat enregistrée');
   elsif NEW.urgent then
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'demande_urgente','unitaire',NEW.id,NEW.reference,'🚨 DEMANDE URGENTE — à examiner en priorité (Express non souscrit)');
   else
     perform public.meca_push_enqueue('demande:unitaire:'||NEW.id,'nouvelle_demande','unitaire',NEW.id,NEW.reference,'Nouvelle demande de recherche enregistrée');
   end if;
   return NEW;
 end if;
 if NEW.statut='reussite' and OLD.statut is distinct from NEW.statut then
   perform public.meca_push_enqueue('resultat:reussite:'||NEW.id,'piece_trouvee','unitaire',NEW.id,NEW.reference,'Une source compatible a été trouvée ; résultat à consulter');
 end if;
 if NEW.statut='echec' and OLD.statut is distinct from NEW.statut then
   perform public.meca_push_enqueue('resultat:echec:'||NEW.id,'recherche_infructueuse','unitaire',NEW.id,NEW.reference,'La recherche est clôturée sans résultat');
 end if;
 if NEW.initial_paid_at is not null and OLD.initial_paid_at is null then
   perform public.meca_push_enqueue('paiement:initial:'||NEW.id,'paiement_initial','unitaire',NEW.id,NEW.reference,'Paiement confirmé : recherche à démarrer');
 end if;
 if NEW.solde_paid_at is not null and OLD.solde_paid_at is null then
   perform public.meca_push_enqueue('paiement:solde:'||NEW.id,'solde_regle','unitaire',NEW.id,NEW.reference,'Paiement du solde confirmé');
 end if;
 if NEW.statut='devis_envoye' and OLD.statut is distinct from NEW.statut then
   perform public.meca_push_enqueue('proposition:'||NEW.id,'devis_emis','unitaire',NEW.id,NEW.reference,'Proposition envoyée, en attente de réponse');
 end if;
 if NEW.devis_decision='accepte' and OLD.devis_decision is distinct from NEW.devis_decision then
   perform public.meca_push_enqueue('devis:accepte:'||NEW.id,'devis_accepte','unitaire',NEW.id,NEW.reference,'Le client a accepté son devis ; paiement initial attendu');
 end if;
 if NEW.devis_decision='refuse' and OLD.devis_decision is distinct from NEW.devis_decision then
   perform public.meca_push_enqueue('devis:refuse:'||NEW.id,'devis_refuse','unitaire',NEW.id,NEW.reference,'Le client a refusé son devis ; dossier clôturé');
 end if;
 if NEW.express_option is not null and OLD.express_option is distinct from NEW.express_option then
   perform public.meca_push_enqueue('urgent:'||NEW.id||':'||NEW.express_option,'dossier_urgent','unitaire',NEW.id,NEW.reference,'Une demande comporte une option Express');
 end if;
 return NEW;
end $function$;
