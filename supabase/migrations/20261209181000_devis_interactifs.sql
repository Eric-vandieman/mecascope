-- Accept a refusal as a first-class dossier state. Keep the existing statuses.
alter table public.meca_demandes_unitaires
 drop constraint meca_demandes_unitaires_statut_check,
 add constraint meca_demandes_unitaires_statut_check
 check (statut in ('deposee','devis_envoye','acompte_paye','reussite','solde_paye','echec','annulee','refuse')),
 drop constraint meca_demandes_unitaires_devis_total_personnalise_centimes_check,
 add constraint meca_demandes_unitaires_devis_total_personnalise_centimes_check
 check (devis_total_personnalise_centimes between 200 and 200000 or
        (mode_paiement='paiement_direct' and coalesce(details->>'_meca_devis_interactif','')='true' and devis_total_personnalise_centimes between 50 and 200000)),
 drop constraint meca_devis_acompte_inferieur_total,
 add constraint meca_devis_acompte_inferieur_total check (
  (devis_total_personnalise_centimes is null and devis_acompte_personnalise_centimes is null)
  or (devis_total_personnalise_centimes is not null and devis_acompte_personnalise_centimes is not null and devis_acompte_personnalise_centimes<devis_total_personnalise_centimes)
  or (mode_paiement='empreinte' and coalesce(details->>'_meca_human_hold_v1','')='true' and coalesce(devis_total_personnalise_centimes,0) in (3990,6990) and devis_acompte_personnalise_centimes is null)
  or (mode_paiement='paiement_direct' and coalesce(devis_total_personnalise_centimes,0) between
      (case when details->>'_meca_devis_interactif'='true' then 50 else 1900 end) and 200000 and devis_acompte_personnalise_centimes is null)
 );
-- Atomic negotiation: no interval in which the old quote can still be accepted.
create function public.meca_service_negocier_devis(p_hash text,p_version integer,p_motif text,p_modifications text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare d record; now_at timestamptz:=now();
begin
 if coalesce(p_hash,'')!~'^[a-f0-9]{64}$' or p_version is null or p_version<1
    or length(trim(coalesce(p_motif,''))) not between 5 and 1200
    or length(trim(coalesce(p_modifications,''))) not between 1 and 1200 then return false; end if;
 update public.meca_demandes_unitaires
 set revision_demandee_le=now_at,revision_demande_details=jsonb_build_object('type','negociation','motif',p_motif,'modifications',p_modifications,'version_devis',p_version),modifie_le=now_at
 where jeton_hash=p_hash and coalesce(devis_version,1)=p_version and mode_paiement='paiement_direct' and statut='devis_envoye'
  and devis_decision='en_attente' and revision_demandee_le is null and initial_paid_at is null and initial_session is null
  and cloture_admin_le is null and supprime_admin_le is null
 returning id,reference into d;
 if not found then return false; end if;
 insert into public.meca_messages_dossiers(dossier_id,auteur,contenu,canal_dossier)
 values(d.id,'client','Négociation du devis n° '||p_version||E'\nMotif : '||trim(p_motif)||E'\nModification souhaitée : '||trim(p_modifications),'devis');
 -- Existing message trigger creates the admin alert exactly once.
 return true;
end $$;
revoke all on function public.meca_service_negocier_devis(text,integer,text,text) from public,anon,authenticated;
grant execute on function public.meca_service_negocier_devis(text,integer,text,text) to service_role;

-- Serialize starting a quote against starting a direct invoice for the same dossier.
create function mecascope_interne.proteger_devis_facture()
returns trigger language plpgsql security definer set search_path='' as $$
declare d record;
begin
 if TG_TABLE_NAME='meca_demandes_unitaires' then
  if new.details->>'_meca_devis_interactif'='true' and new.statut='devis_envoye' and
   (old.details->>'_meca_devis_interactif' is distinct from 'true' or old.devis_version is distinct from new.devis_version) and exists(
    select 1 from public.meca_factures_directes f where f.dossier_id=new.id and f.statut in ('preparation','open','paid','uncollectible')
   ) then raise unique_violation using message='Une facture est déjà engagée pour ce dossier.';end if;
  return new;
 end if;
 select id,details,statut,devis_decision into d from public.meca_demandes_unitaires where id=new.dossier_id for update;
 if found and d.details->>'_meca_devis_interactif'='true' and d.devis_decision is distinct from 'refuse' and
   (new.vehicule_etape is distinct from 'vehicule_solde') then
  raise unique_violation using message='Un devis interactif est déjà engagé pour ce dossier.';
 end if;
 return new;
end $$;
revoke all on function mecascope_interne.proteger_devis_facture() from public,anon,authenticated;
create trigger proteger_devis_facture before update of details,devis_version on public.meca_demandes_unitaires
 for each row execute function mecascope_interne.proteger_devis_facture();
create trigger proteger_facture_devis before insert on public.meca_factures_directes
 for each row execute function mecascope_interne.proteger_devis_facture();

-- The original notification uses one key per dossier. Revisions may also be refused.
create function mecascope_interne.notifier_refus_devis_revise()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.details->>'_meca_devis_interactif'='true' and new.devis_version>1 and new.devis_decision='refuse'
    and old.devis_decision is distinct from new.devis_decision and exists(
     select 1 from public.meca_admin_notifications where event_key='devis:refuse:'||new.id
    ) then
  perform public.meca_push_enqueue('devis:refuse:'||new.id||':v'||new.devis_version,'devis_refuse','unitaire',new.id,new.reference,'Le client a refusé la nouvelle version du devis.');
 end if;
 return new;
end $$;
revoke all on function mecascope_interne.notifier_refus_devis_revise() from public,anon,authenticated;
create trigger notifier_refus_devis_revise before update of devis_decision on public.meca_demandes_unitaires
 for each row execute function mecascope_interne.notifier_refus_devis_revise();
