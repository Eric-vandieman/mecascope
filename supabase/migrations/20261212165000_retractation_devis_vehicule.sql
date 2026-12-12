-- A durable record and an unread dossier message created in the same transaction.
alter table public.meca_demandes_unitaires add column if not exists devis_retractation_lien_hash text;
create table if not exists public.meca_retractations_vehicule (
 dossier_id uuid primary key references public.meca_demandes_unitaires(id) on delete restrict,
 devis_version integer not null,
 reference text not null,
 nom text not null,
 prenom text not null,
 email text not null,
 declaration text not null,
 recue_le timestamptz not null default clock_timestamp(),
 accuse_resend_id text
);
alter table public.meca_retractations_vehicule enable row level security;
revoke all on public.meca_retractations_vehicule from public, anon, authenticated;
grant select, update on public.meca_retractations_vehicule to service_role;
-- Do not expose the persistent receipt-link hash via the regular dossier columns;
-- it is a one-way hash of the existing personal link, not an access token.
create index if not exists meca_devis_retractation_lien_idx on public.meca_demandes_unitaires(devis_retractation_lien_hash) where devis_retractation_lien_hash is not null;
create or replace function mecascope_interne.proteger_retractation_vehicule()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.details->>'_meca_intake_kind'='vehicle' and new.mode_paiement='paiement_direct' and new.devis_decision='accepte' then
   new.devis_retractation_lien_hash:=coalesce(old.devis_retractation_lien_hash, new.jeton_hash);
 else new.devis_retractation_lien_hash:=null;
 end if;
 if old.details ? '_meca_vehicule_retractation_le' then
   if new.initial_session is distinct from old.initial_session or new.devis_version is distinct from old.devis_version
   or (new.statut is distinct from old.statut and new.statut in ('reussite','solde_paye'))
   or (new.recherche_debut_le is distinct from old.recherche_debut_le and new.recherche_debut_le is not null)
   then raise check_violation using message='La mission a fait l’objet d’une déclaration de rétractation.'; end if;
   new.details:=coalesce(new.details,'{}'::jsonb)||jsonb_build_object('_meca_vehicule_retractation_le',old.details->>'_meca_vehicule_retractation_le');
 end if;
 return new;
end $$;
revoke all on function mecascope_interne.proteger_retractation_vehicule() from public,anon,authenticated;
create trigger meca_proteger_retractation_vehicule before update on public.meca_demandes_unitaires
 for each row execute function mecascope_interne.proteger_retractation_vehicule();
create or replace function public.meca_service_retractation_vehicule(p_hash text,p_nom text,p_prenom text,p_email text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.meca_demandes_unitaires%rowtype; a public.meca_retractations_vehicule%rowtype;
begin
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_nom is null or p_prenom is null or p_email is null
 or length(btrim(p_nom)) not between 1 and 120 or length(btrim(p_prenom)) not between 1 and 120 or length(p_email)>254
 then return null; end if;
 select * into d from public.meca_demandes_unitaires
 where (jeton_hash=p_hash or devis_retractation_lien_hash=p_hash)
 and mode_paiement='paiement_direct' and details->>'_meca_intake_kind'='vehicle' and details->>'_meca_devis_interactif'='true'
 and devis_decision='accepte' and devis_accepte_le is not null and supprime_admin_le is null
 and lower(btrim(email))=lower(btrim(p_email)) for update;
 if not found then return null; end if;
 select * into a from public.meca_retractations_vehicule where dossier_id=d.id;
 if not found then
  insert into public.meca_retractations_vehicule(dossier_id,devis_version,reference,nom,prenom,email,declaration)
  values(d.id,coalesce(d.devis_version,1),d.reference,btrim(p_nom),btrim(p_prenom),lower(btrim(d.email)),
  'Je vous informe que je me rétracte du contrat de recherche de véhicule, dossier '||d.reference||', devis version '||coalesce(d.devis_version,1)||'.')
  returning * into a;
  update public.meca_demandes_unitaires set details=coalesce(details,'{}'::jsonb)||jsonb_build_object('_meca_vehicule_retractation_le',a.recue_le),modifie_le=a.recue_le where id=d.id;
  insert into public.meca_messages_dossiers(dossier_id,auteur,contenu,cree_le)
   values(d.id,'client','Rétractation à traiter. Suspendre la mission et vérifier le règlement. Déclaration de '||a.prenom||' '||a.nom||' : '||a.declaration,a.recue_le);
 end if;
 return to_jsonb(a)||jsonb_build_object('initial_session',d.initial_session,'initial_paid_at',d.initial_paid_at);
end $$;
revoke all on function public.meca_service_retractation_vehicule(text,text,text,text) from public, anon, authenticated;
grant execute on function public.meca_service_retractation_vehicule(text,text,text,text) to service_role;

create or replace function mecascope_interne.proteger_facture_retractation_vehicule()
returns trigger language plpgsql security definer set search_path='' as $$
declare retrait boolean;
begin
 if new.vehicule_etape='vehicule_solde' then
   select (details ? '_meca_vehicule_retractation_le') into retrait
   from public.meca_demandes_unitaires where id=new.dossier_id for update;
   if retrait then raise check_violation using message='Rétractation enregistrée : aucun nouveau complément.'; end if;
 end if;
 return new;
end $$;
revoke all on function mecascope_interne.proteger_facture_retractation_vehicule() from public,anon,authenticated;
create trigger meca_proteger_facture_retractation_vehicule before insert on public.meca_factures_directes
 for each row execute function mecascope_interne.proteger_facture_retractation_vehicule();
