-- Les dossiers historiques restent sur acompte/solde tant qu'un nouveau devis n'est pas accepté.
-- La bascule est explicite et réservée aux dossiers sans paiement encaissé.
create or replace function public.meca_preparer_nouveau_devis_empreinte(p_dossier uuid)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
 if current_user not in ('postgres','service_role') then
   raise exception 'Accès réservé au serveur';
 end if;
 update public.meca_demandes_unitaires
 set mode_paiement='empreinte',empreinte_statut='en_attente',
     empreinte_payment_intent=null,empreinte_montant_centimes=null,
     empreinte_autorisee_le=null,empreinte_capture_avant=null,
     empreinte_capturee_le=null,empreinte_annulee_le=null,
     recherche_debut_le=null,recherche_fin_max_le=null,resultat_verifie_le=null,
     devis_decision='en_attente',devis_accepte_le=null,
     initial_session=null,solde_session=null,modifie_le=now()
 where id=p_dossier and initial_paid_at is null and solde_paid_at is null
   and empreinte_payment_intent is null and statut in ('deposee','devis_envoye')
   and devis_decision in ('en_attente','refuse');
 get diagnostics n=row_count;
 return n=1;
end $$;
revoke all on function public.meca_preparer_nouveau_devis_empreinte(uuid) from public,anon,authenticated;
grant execute on function public.meca_preparer_nouveau_devis_empreinte(uuid) to service_role;
