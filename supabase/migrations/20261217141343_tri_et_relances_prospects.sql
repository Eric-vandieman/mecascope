-- Use the same commercial thresholds as administration/prospect-followup.js.
create function mecascope_interne.interet_prospect(d jsonb)
returns integer language plpgsql immutable set search_path = ''
as $$
declare
 kind text:=d->>'_meca_intake_kind';
 override text:=d->>'_meca_prospect_interest';
 raw_budget text:=replace(regexp_replace(coalesce(d->>'budget',''),'[[:space:]€  ]','','g'),',','.');
 budget numeric;
 vehicle text:=translate(lower(concat_ws(' ',d->>'vehicleType',d->>'brand',d->>'model')),'àâäçéèêëîïôöùûüÿ','aaaceeeeiioouuuy');
 part text:=translate(lower(trim(coalesce(d->>'part',''))),'àâäçéèêëîïôöùûüÿ','aaaceeeeiioouuuy');
begin
 if override in ('1','2','3','4','5') then return override::integer; end if;
 if kind='vehicle' then
   if raw_budget ~ '^[0-9]{1,14}([.][0-9]{0,8})?$' then budget:=raw_budget::numeric; end if;
   if budget>=30000 or vehicle ~ '\mprestige\M|\mcollection\M|\mferrari\M|\mlamborghini\M|\maston martin\M|\mmclaren\M|\mrolls.royce\M|\mbentley\M|\mporsche 911\M' then return 5; end if;
   if budget>=15000 then return 4; end if;
   if budget>=7500 then return 3; end if;
   if budget>0 then return 2; end if;
   return 3;
 end if;
 if kind='inspection' then return 4; end if;
 if kind='part' or (coalesce(kind,'')='' and part<>'') then
   if part='' then return null; end if;
   if part ~ '\m(rare|introuvable|de collection)\M' then return 4; end if;
   if part ~ '^(?:(?:un|une|le|la|du)[[:space:]]+)?(?:moteur|boite(?: de vitesses)?|pont|culasse|boite de transfert|differentiel)\M'
      and part !~ '(essuie.glace|leve.vitre|ventilat|centralisation|toit ouvrant|demarreur|verrou|siege|lave.glace)' then return 3; end if;
   return 1;
 end if;
 return null;
end;
$$;
revoke all on function mecascope_interne.interet_prospect(jsonb) from public,anon,authenticated;

-- Preserve the existing request filters and permissions; change only the prospect views.
CREATE OR REPLACE FUNCTION public.meca_admin_demandes_page_intake(p_page integer DEFAULT 1, p_taille integer DEFAULT 20, p_recherche text DEFAULT ''::text, p_statut text DEFAULT 'tous'::text, p_type text DEFAULT 'tous'::text, p_kind text DEFAULT 'tous'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_page integer:=greatest(1,least(coalesce(p_page,1),100000)); v_size integer:=greatest(1,least(coalesce(p_taille,20),100)); v_result jsonb;
begin
 if auth.uid() is null or not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege using message='Administration réservée';end if;
 with invoice_hits as (
 select f.dossier_id, string_agg(coalesce(f.reference_mensuelle,f.numero_stripe), ', ' order by f.emission_stripe_le desc) as facture_references
 from public.meca_factures_directes f
 where upper(trim(coalesce(p_recherche,'')))<>'' and (
   f.reference_mensuelle=regexp_replace(upper(trim(p_recherche)),'^MS[ -]?','MS-') or upper(f.numero_stripe)=upper(trim(p_recherche)))
 group by f.dossier_id
 ), quote_hits as (
 select dossier_id,reference_devis from mecascope_interne.references_devis where envoi_confirme_le is not null and reference_devis=regexp_replace(upper(trim(coalesce(p_recherche,''))),'^MS[ -]?','MS-')
 ), unified as (
 select d.id,d.reference,d.contact,d.email,d.telephone,d.details,d.statut,d.offre,d.cree_le,d.devis_decision,d.devis_envoye_le,d.initial_paid_at,d.solde_paid_at,d.urgent,d.questions_envoyees_le,d.questions_email_accepte_le,d.questions_lien_consulte_le,d.questions_reponse_client_le,(case when d.garage_id is null then 'particulier' else 'professionnel_unitaire' end)::text as type_dossier,d.garage_id,d.cloture_admin_le,d.revision_demandee_le,jsonb_build_object('proposition_texte',d.proposition_texte,'devis_version',d.devis_version,'devis_email_resend_id',d.devis_email_resend_id,'devis_email_envoye_le',d.devis_email_envoye_le,'devis_email_delivre_le',d.devis_email_delivre_le,'devis_email_delivre_confirme',d.devis_email_delivre_confirme,'devis_email_ouverture_detectee_le',d.devis_email_ouverture_detectee_le,'devis_email_delivre_verifie_le',d.devis_email_delivre_verifie_le,'devis_page_consultee_le',d.devis_page_consultee_le,'devis_page_consultations',d.devis_page_consultations,'devis_total_personnalise_centimes',d.devis_total_personnalise_centimes,'devis_acompte_personnalise_centimes',d.devis_acompte_personnalise_centimes,'qualification_ia',d.qualification_ia,'revision_demandee_le',d.revision_demandee_le,'revision_demande_details',d.revision_demande_details,'sans_plafond_confirme',d.sans_plafond_confirme,'options_paiement_avance',d.options_paiement_avance,'express_option',d.express_option,'reservation_option',d.reservation_option) as payload
 from public.meca_demandes_unitaires d where d.supprime_admin_le is null
 and not mecascope_interne.dossier_facturation_terminee(d.id,d.details->>'_meca_intake_kind')
 union all
 select r.id,'PRO-'||left(r.id::text,8),coalesce(g.nom,g.contact,'Professionnel'),u.email,g.telephone,
 jsonb_build_object('brand',r.marque,'model',r.modele,'year',r.annee,'part',r.piece,'ref',r.reference_piece,'budget',r.budget),
 r.statut,null::text,r.cree_le,null::text,null::timestamptz,null::timestamptz,null::timestamptz,false,null::timestamptz,null::timestamptz,null::timestamptz,null::timestamptz, 'professionnel',r.garage_id,r.cloture_admin_le,null::timestamptz,'{}'::jsonb
 from public.meca_recherches r left join public.meca_garages g on g.id=r.garage_id left join auth.users u on u.id=g.owner_id
 ), filtered as (
 select unified.*,invoice_hits.facture_references,quote_hits.reference_devis as devis_recherche,suivi.etat as suivi_client from unified cross join lateral (select mecascope_interne.suivi_demande_client(unified.id) as etat) suivi left join invoice_hits on invoice_hits.dossier_id=unified.id left join quote_hits on quote_hits.dossier_id=unified.id
 where ((p_statut='dossiers_clotures' and cloture_admin_le is not null) or (p_statut is distinct from 'dossiers_clotures' and (cloture_admin_le is null or invoice_hits.dossier_id is not null or quote_hits.dossier_id is not null))) and (coalesce(p_type,'tous')='tous' or (type_dossier=p_type or (p_type='professionnel' and type_dossier='professionnel_unitaire')))
 and (coalesce(p_kind,'tous')='tous' or (p_kind='vehicle' and statut<>'prospect' and details->>'_meca_intake_kind'='vehicle') or (p_kind='inspection' and details->>'_meca_intake_kind'='inspection') or (p_kind='part' and statut<>'prospect' and coalesce(details->>'_meca_intake_kind','part') not in ('vehicle','inspection')))
 and (coalesce(p_statut,'tous') in ('','tous','dossiers_clotures') or (statut=p_statut and p_statut<>'deposee') or (p_statut='prospect_relances' and statut='prospect' and cloture_admin_le is null and details->>'_meca_prospect_followup_on' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') or (p_statut='deposee' and suivi.etat is null and ((statut='deposee' and questions_envoyees_le is null) or (statut='devis_envoye' and devis_decision='en_attente' and payload->>'devis_email_envoye_le' is null and details->>'_meca_ordre_mission'='true') or (type_dossier='professionnel' and statut='nouvelle'))) or (p_statut='clients_a_contacter_48h' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null and (payload->>'devis_email_envoye_le') is not null and (payload->>'devis_email_envoye_le')::timestamptz<=now()-interval '48 hours' and (payload->>'devis_email_ouverture_detectee_le') is null and (payload->>'devis_page_consultee_le') is null and initial_paid_at is null and solde_paid_at is null and not exists(select 1 from public.meca_messages_dossiers msg where msg.dossier_id=unified.id and msg.auteur='client' and msg.cree_le>=(unified.payload->>'devis_email_envoye_le')::timestamptz)) or (p_statut='questions_posees' and questions_envoyees_le is not null and questions_reponse_client_le is null and statut='deposee') or ((p_statut='devis_en_attente' and statut='devis_envoye' and devis_decision='en_attente' and revision_demandee_le is null) or (p_statut='revision_demandee' and revision_demandee_le is not null)))
 and (trim(coalesce(p_recherche,''))='' or invoice_hits.dossier_id is not null or quote_hits.dossier_id is not null or concat_ws(' ',reference,contact,email,telephone,details->>'brand',details->>'model',details->>'part',details->>'ref') ilike '%'||replace(replace(left(trim(p_recherche),120),'%','\%'),'_','\_')||'%' escape '\')
 ), pagination as (select * from filtered order by (statut='prospect') desc,case when p_statut in ('prospect','prospect_relances') and statut='prospect' then mecascope_interne.interet_prospect(details) end desc nulls last,case when statut='prospect' then nullif(details->>'_meca_prospect_followup_on','') end asc nulls last,cree_le desc,id desc limit v_size offset (v_page-1)*v_size)
 select jsonb_build_object('items',coalesce((select jsonb_agg((to_jsonb(p)-'payload')||p.payload order by (p.statut='prospect') desc,case when p_statut in ('prospect','prospect_relances') and p.statut='prospect' then mecascope_interne.interet_prospect(p.details) end desc nulls last,case when p.statut='prospect' then nullif(p.details->>'_meca_prospect_followup_on','') end asc nulls last,p.cree_le desc,p.id desc) from pagination p),'[]'::jsonb),'total',(select count(*) from filtered),'page',v_page,'taille',v_size,'total_pages',greatest(1,ceil((select count(*)::numeric from filtered)/v_size)::integer)) into v_result;
 return v_result;
end $function$;
