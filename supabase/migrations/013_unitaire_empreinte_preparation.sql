-- Préparation non destructive. À appliquer uniquement avec le parcours complet.
alter table public.meca_demandes_unitaires
 add column if not exists mode_paiement text not null default 'acompte_solde' check (mode_paiement in ('acompte_solde','empreinte')),
 add column if not exists empreinte_payment_intent text unique,
 add column if not exists empreinte_statut text check (empreinte_statut is null or empreinte_statut in ('en_attente','autorisee','renouvellement_requis','capturee','annulee','expiree')),
 add column if not exists empreinte_montant_centimes integer check (empreinte_montant_centimes is null or empreinte_montant_centimes between 100 and 200000),
 add column if not exists empreinte_capture_avant timestamptz,
 add column if not exists empreinte_autorisee_le timestamptz,
 add column if not exists empreinte_capturee_le timestamptz,
 add column if not exists empreinte_annulee_le timestamptz,
 add column if not exists recherche_debut_le timestamptz,
 add column if not exists recherche_fin_max_le timestamptz,
 add column if not exists resultat_verifie_le timestamptz;
alter table public.meca_demandes_unitaires drop constraint if exists meca_unitaire_web_sans_contact;
alter table public.meca_demandes_unitaires add constraint meca_unitaire_web_sans_contact check (offre is distinct from 'web_mondiale' or (coalesce(reservation_option,false)=false and coalesce(reservation_validee,false)=false));
do $$ declare c record; begin for c in select conname from pg_constraint where conrelid='public.meca_demandes_unitaires'::regclass and contype='c' and pg_get_constraintdef(oid) like '%offre%' and pg_get_constraintdef(oid) like '%ciblee%' loop execute format('alter table public.meca_demandes_unitaires drop constraint %I',c.conname); end loop; end $$;
alter table public.meca_demandes_unitaires add constraint meca_unitaire_offres_valides check (offre is null or offre in ('web_mondiale','ciblee','approfondie','expert'));
