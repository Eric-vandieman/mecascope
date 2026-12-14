-- Private submissions: no anonymous or authenticated PostgREST access.
create table public.meca_avis_facturation (
 dossier_id uuid primary key references public.meca_demandes_unitaires(id) on delete cascade,
 facture_id uuid not null unique references public.meca_factures_directes(id) on delete cascade,
 qualite smallint not null check (qualite between 1 and 5),
 relation smallint not null check (relation between 1 and 5),
 recommander text check (recommander in ('oui','peut-etre','non')),
 souhaite text not null default '' check (char_length(souhaite)<=280),
 commentaire text not null default '' check (char_length(commentaire)<=1200),
 accord_publication boolean not null default false,
 accord_version text not null,
 prenom_public text not null default '' check (char_length(prenom_public)<=35),
 initiale_publique text not null default '' check (char_length(initiale_publique)<=1),
 ville_publique text not null default '' check (char_length(ville_publique)<=60),
 recu_le timestamptz not null default now(),
 check (accord_publication or (prenom_public='' and initiale_publique='' and ville_publique='')),
 check (not accord_publication or char_length(btrim(commentaire))>0)
);
alter table public.meca_avis_facturation enable row level security;
revoke all on public.meca_avis_facturation from public, anon, authenticated;
grant select,insert,delete on public.meca_avis_facturation to service_role;
create table public.meca_formules_appel_facture (
 dossier_id uuid primary key references public.meca_demandes_unitaires(id) on delete cascade,
 formule text not null check (char_length(formule) between 2 and 100)
);
alter table public.meca_formules_appel_facture enable row level security;
revoke all on public.meca_formules_appel_facture from public, anon, authenticated;
grant select,insert,update on public.meca_formules_appel_facture to service_role;
