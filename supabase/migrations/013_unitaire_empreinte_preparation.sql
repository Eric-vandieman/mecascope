-- Préparation additive, sans changement du flux acompte/solde en production.
-- Ne pas exécuter avant déploiement complet du nouveau parcours.
alter table public.meca_demandes_unitaires
 add column if not exists mode_paiement text not null default 'acompte_solde',
 add column if not exists empreinte_payment_intent text,
 add column if not exists empreinte_statut text,
 add column if not exists empreinte_montant_centimes integer,
 add column if not exists empreinte_capture_avant timestamptz,
 add column if not exists empreinte_autorisee_le timestamptz,
 add column if not exists empreinte_capturee_le timestamptz,
 add column if not exists empreinte_annulee_le timestamptz,
 add column if not exists recherche_debut_le timestamptz,
 add column if not exists recherche_fin_max_le timestamptz,
 add column if not exists resultat_verifie_le timestamptz;
create unique index if not exists meca_empreinte_payment_intent_unique
 on public.meca_demandes_unitaires(empreinte_payment_intent)
 where empreinte_payment_intent is not null;
alter table public.meca_demandes_unitaires
 add constraint meca_mode_paiement_valid check(mode_paiement in ('acompte_solde','empreinte')),
 add constraint meca_empreinte_statut_valid check(empreinte_statut is null or empreinte_statut in ('en_attente','autorisee','renouvellement_requis','capturee','annulee','expiree')),
 add constraint meca_empreinte_montant_valid check(empreinte_montant_centimes is null or empreinte_montant_centimes between 100 and 200000),
 add constraint meca_empreinte_dates_valid check(recherche_fin_max_le is null or recherche_debut_le is null or recherche_fin_max_le <= recherche_debut_le + interval '7 days');
-- Ne pas élargir ici les contraintes sur offre/statut : elles doivent être migrées
-- de façon coordonnée avec la publication des nouvelles formules et du webhook.
