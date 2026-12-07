-- Aucune modification du devis, de l’empreinte ou du dossier par ce registre.
create table public.meca_factures_directes (
 id uuid primary key default gen_random_uuid(),
 dossier_id uuid not null references public.meca_demandes_unitaires(id) on delete restrict,
 demande_id uuid not null unique,
 montant_centimes integer not null check(montant_centimes between 50 and 99999999),
 libelle text not null check(char_length(libelle) between 3 and 160),
 destinataire text not null,
 nom_facturation text not null,
 adresse jsonb,
 reference_dossier text not null,
 stripe_customer_id text unique,
 stripe_invoice_id text unique,
 statut text not null default 'preparation' check(statut in ('preparation','open','paid','void','uncollectible')),
 cree_le timestamptz not null default now(),
 envoi_tente_le timestamptz,
 envoye_le timestamptz,
 regle_le timestamptz
);
create index meca_factures_directes_dossier on public.meca_factures_directes(dossier_id,cree_le desc);
create unique index meca_factures_directes_seule_ouverte on public.meca_factures_directes(dossier_id)
 where statut in ('preparation','open');
alter table public.meca_factures_directes enable row level security;
revoke all on public.meca_factures_directes from public,anon,authenticated;
grant select,insert,update on public.meca_factures_directes to service_role;
