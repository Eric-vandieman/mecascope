-- Additive upgrade for the existing recherche passive pilot.
create table if not exists public.meca_clients_passifs (
 id uuid primary key default gen_random_uuid(), recherche_id uuid unique references mecascope_interne.recherches_autonomes(id),
 utilisateur uuid, nom text not null, prenom text not null, email text not null, telephone text not null,
 criteres jsonb not null, zone text not null check (zone in ('france','monde')),
 statut text not null default 'veille' check (statut in ('veille','piste_a_verifier','contacte','offre_envoyee','paye','cloture')),
 titre_piece text, fournisseur_url text, fournisseur_note text, preuve_verifiee_le timestamptz,
 proposition_jeton_hash text unique, proposition_envoyee_le timestamptz, stripe_session_id text unique,
 paiement_confirme_le timestamptz, derniere_recherche_le timestamptz, dernier_message_le timestamptz,
 cree_le timestamptz not null default now(), modifie_le timestamptz not null default now(), checkout_revision integer not null default 0
);
create table if not exists public.meca_clients_passifs_messages (
 id bigint generated always as identity primary key, passif_id uuid not null references public.meca_clients_passifs(id),
 sujet text not null, contenu text not null, type text not null, resend_id text, envoye_le timestamptz not null default now()
);
alter table public.meca_clients_passifs
 alter column recherche_id drop not null, alter column utilisateur drop not null,
 add column if not exists dossier_id uuid,
 add column if not exists origine_dossier text,
 add column if not exists duree_jours integer check (duree_jours in (7,15,30)),
 add column if not exists expire_le timestamptz,
 add column if not exists consentement_veille_le timestamptz,
 add column if not exists motif_cloture text,
 add column if not exists pistes jsonb not null default '[]'::jsonb,
 add column if not exists moteur_revision text,
 add column if not exists prochaine_recherche_le timestamptz not null default now(),
 add column if not exists humain_jeton_hash text,
 add column if not exists humain_expire_le timestamptz,
 add column if not exists lien_envoye_le timestamptz,
 add column if not exists lien_resend_id text;
create unique index if not exists meca_passif_dossier_unique on public.meca_clients_passifs(dossier_id);
create unique index if not exists meca_passif_humain_jeton on public.meca_clients_passifs(humain_jeton_hash) where humain_jeton_hash is not null;
create index if not exists meca_passif_attente on public.meca_clients_passifs(prochaine_recherche_le) where statut='veille' and consentement_veille_le is not null;
alter table public.meca_clients_passifs enable row level security;
alter table public.meca_clients_passifs_messages enable row level security;
revoke all on public.meca_clients_passifs,public.meca_clients_passifs_messages from public,anon,authenticated;
grant select,insert,update on public.meca_clients_passifs,public.meca_clients_passifs_messages to service_role;
do $$ declare seq text;
begin
 seq:=pg_get_serial_sequence('public.meca_clients_passifs_messages','id');
 if seq is not null then execute 'GRANT USAGE, SELECT ON SEQUENCE '||seq||' TO service_role'; end if;
end $$;

create or replace function public.meca_passif_source(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Accès interdit' using errcode='42501';end if;
 select jsonb_build_object('origine','unitaire','utilisateur',d.particulier_id,'nom',coalesce(nullif(u.raw_user_meta_data->>'nom',''),d.contact),'prenom',coalesce(u.raw_user_meta_data->>'prenom',''),
  'email',d.email,'telephone',d.telephone,'criteres',coalesce(d.details,'{}'::jsonb)) into result
 from public.meca_demandes_unitaires d left join auth.users u on u.id=d.particulier_id where d.id=p_id and d.supprime_admin_le is null;
 if found then return result;end if;
 select jsonb_build_object('origine','pro','utilisateur',g.owner_id,'nom',coalesce(nullif(g.contact,''),g.nom),'prenom','',
  'email',u.email,'telephone',g.telephone,
  'criteres',jsonb_build_object('vehicleType','automobile','brand',r.marque,'model',r.modele,'year',r.annee,'part',r.piece,'ref',r.reference_piece)) into result
 from public.meca_recherches r join public.meca_garages g on g.id=r.garage_id left join auth.users u on u.id=g.owner_id where r.id=p_id;
 if found then return result;end if;
 select jsonb_build_object('origine','web','utilisateur',r.utilisateur,'nom',coalesce(co.nom,v.nom,''),'prenom',coalesce(co.prenom,''),
  'email',coalesce(co.email,v.email),'telephone',coalesce(co.telephone,v.telephone),
  'criteres',coalesce(r.criteres->'saisie_formulaire','{}'::jsonb)||r.criteres) into result
 from mecascope_interne.recherches_autonomes r left join public.meca_auto_visiteurs v on v.utilisateur=r.utilisateur
 left join lateral (select co.* from mecascope_interne.auto_commandes c join mecascope_interne.auto_coordonnees_paiement co on co.commande_id=c.id
                    where c.recherche_id=r.id and c.statut='payee' order by c.cree_le desc limit 1) co on true where r.id=p_id;
 return result;
end $$;
revoke execute on function public.meca_passif_source(uuid) from public,anon,authenticated;
grant execute on function public.meca_passif_source(uuid) to service_role;

create or replace function public.meca_passif_claim(p_limit int default 4) returns setof public.meca_clients_passifs
language plpgsql volatile security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Accès interdit' using errcode='42501';end if;
 update public.meca_clients_passifs set statut='cloture',motif_cloture='expiration',modifie_le=now()
 where statut in ('veille','contacte','piste_a_verifier') and expire_le<=now() and stripe_session_id is null;
 return query with eligible as (
  select id from public.meca_clients_passifs where statut='veille' and consentement_veille_le is not null
   and (expire_le is null or expire_le>now()) and prochaine_recherche_le<=now()
  order by prochaine_recherche_le,id limit greatest(1,least(p_limit,6)) for update skip locked
 ) update public.meca_clients_passifs p set prochaine_recherche_le=now()+interval '20 hours' from eligible e where p.id=e.id returning p.*;
end $$;
revoke execute on function public.meca_passif_claim(int) from public,anon,authenticated;
grant execute on function public.meca_passif_claim(int) to service_role;
