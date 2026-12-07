alter table public.meca_messages_dossiers
 add column if not exists canal_dossier text not null default 'echange' check(canal_dossier in ('echange','devis')),
 add column if not exists courriel_resend_id text,
 add column if not exists courriel_accepte_le timestamptz,
 add column if not exists courriel_non_confirme boolean not null default false;

create table if not exists mecascope_interne.evenements_courriels (
 resend_id uuid not null, evenement text not null check(evenement in ('email.delivered','email.opened','email.clicked')),
 premier_le timestamptz not null, primary key(resend_id,evenement)
);
create table if not exists mecascope_interne.devis_courriels (
 resend_id uuid primary key, dossier_id uuid not null references public.meca_demandes_unitaires(id) on delete cascade,
 version integer not null, sujet text not null, contenu text, accepte_le timestamptz not null
);
create index if not exists meca_devis_courriels_dossier on mecascope_interne.devis_courriels(dossier_id,accepte_le desc);
revoke all on mecascope_interne.evenements_courriels,mecascope_interne.devis_courriels from public,anon,authenticated;

create or replace function public.meca_resend_evenement(p_id uuid,p_type text,p_date timestamptz)
returns void language sql security definer set search_path='' as $$
 insert into mecascope_interne.evenements_courriels values(p_id,p_type,p_date)
 on conflict (resend_id,evenement) do update set premier_le=least(evenements_courriels.premier_le,excluded.premier_le);
$$;
create or replace function public.meca_devis_courriel_archive(p_id uuid,p_dossier uuid,p_version int,p_sujet text,p_texte text,p_date timestamptz)
returns void language sql security definer set search_path='' as $$
 insert into mecascope_interne.devis_courriels values(p_id,p_dossier,p_version,p_sujet,p_texte,p_date) on conflict do nothing;
$$;
create or replace function mecascope_interne.meca_courriel_evenements(p_id text)
returns jsonb language sql stable set search_path='' as $$
 select coalesce(jsonb_object_agg(evenement,premier_le),'{}'::jsonb) from mecascope_interne.evenements_courriels
 where resend_id=case when p_id~*'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then p_id::uuid end;
$$;
create or replace function public.meca_passif_courriels(p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('sujet',sujet,'contenu',contenu,'type',type,'envoye_le',envoye_le,
 'courriel_accepte_le',case when resend_id is not null then envoye_le end,'evenements',mecascope_interne.meca_courriel_evenements(resend_id))
 order by envoye_le desc,id desc),'[]'::jsonb)
 from (select * from public.meca_clients_passifs_messages where passif_id=p_id order by envoye_le desc,id desc limit 100) m;
$$;
revoke all on function public.meca_resend_evenement(uuid,text,timestamptz),public.meca_devis_courriel_archive(uuid,uuid,int,text,text,timestamptz),
 public.meca_passif_courriels(uuid),mecascope_interne.meca_courriel_evenements(text) from public,anon,authenticated;
grant execute on function public.meca_resend_evenement(uuid,text,timestamptz),public.meca_devis_courriel_archive(uuid,uuid,int,text,text,timestamptz),
 public.meca_passif_courriels(uuid) to service_role;

-- Only the last legacy quote has an exact Resend ID and timestamp. Never infer earlier send dates.
insert into mecascope_interne.devis_courriels
 select devis_email_resend_id::uuid,id,coalesce(devis_version,1),'Devis enregistré',proposition_texte,devis_email_envoye_le
 from public.meca_demandes_unitaires
 where supprime_admin_le is null and devis_email_resend_id~*'^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$'
 and devis_email_envoye_le is not null and length(trim(coalesce(proposition_texte,'')))>0
 on conflict do nothing;

create or replace function public.meca_admin_messages(p_dossier uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not (exists(select 1 from mecascope_interne.administrateurs where utilisateur=auth.uid()) or exists(select 1 from public.meca_admins where user_id=auth.uid())) then raise insufficient_privilege;end if;
 if not exists(select 1 from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null) then raise exception 'Dossier inconnu';end if;
 return jsonb_build_object(
 'dossier',(select jsonb_build_object('id',id,'reference',reference,'contact',contact,'email',email,'statut',statut,'cloture_admin_le',cloture_admin_le) from public.meca_demandes_unitaires where id=p_dossier and supprime_admin_le is null),
 'messages',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'auteur',auteur,'contenu',contenu,'cree_le',cree_le,'canal',canal_dossier,
 'courriel_accepte_le',courriel_accepte_le,'courriel_non_confirme',courriel_non_confirme,'evenements',mecascope_interne.meca_courriel_evenements(courriel_resend_id)) order by cree_le,id),'[]'::jsonb)
 from public.meca_messages_dossiers where dossier_id=p_dossier),
 'devis',(select coalesce(jsonb_agg(jsonb_build_object('sujet',q.sujet,'contenu',q.contenu,'version',q.version,'courriel_accepte_le',q.accepte_le,'evenements',
 case when d.devis_email_resend_id=q.resend_id::text then jsonb_strip_nulls(jsonb_build_object('email.delivered',case when d.devis_email_delivre_confirme then d.devis_email_delivre_le end)) else '{}'::jsonb end
 ||mecascope_interne.meca_courriel_evenements(q.resend_id::text))
 order by q.accepte_le desc,q.resend_id),'[]'::jsonb)
 from mecascope_interne.devis_courriels q join public.meca_demandes_unitaires d on d.id=q.dossier_id where q.dossier_id=p_dossier),
 'resultat',(select to_jsonb(r) from public.meca_resultats_fournisseurs r where dossier_id=p_dossier));
end $$;
create or replace function public.meca_client_conversation(p_jeton text,p_message text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d record;
begin
 if length(coalesce(p_jeton,''))<>64 or p_jeton !~ '^[a-f0-9]{64}$' then raise exception 'Lien invalide';end if;
 select * into d from public.meca_demandes_unitaires where jeton_hash=encode(sha256(convert_to(p_jeton,'UTF8')),'hex') limit 1;
 if not found then raise exception 'Lien invalide';end if;
 if p_message is not null then
  perform 1 from public.meca_demandes_unitaires where id=d.id for update;
  if exists(select 1 from public.meca_messages_dossiers where dossier_id=d.id and auteur='client' and cree_le>now()-interval '30 seconds') then raise exception 'Attendez avant un nouveau message';end if;
  if length(trim(p_message)) not between 1 and 3000 then raise exception 'Message trop long';end if;
  insert into public.meca_messages_dossiers(dossier_id,auteur,contenu,canal_dossier)
   values(d.id,'client',p_message,case when d.devis_email_envoye_le is not null and d.statut in ('devis_envoye','refuse') then 'devis' else 'echange' end);
 end if;
 return jsonb_build_object(
 'reference',d.reference,
 'messages',(select coalesce(jsonb_agg(jsonb_build_object('auteur',auteur,'contenu',contenu,'cree_le',cree_le) order by cree_le),'[]'::jsonb) from public.meca_messages_dossiers where dossier_id=d.id),
 'resultat',(select jsonb_build_object('pays',r.pays,'prix_centimes',r.prix_centimes,'delai',r.delai,'etat',r.etat,'compatibilite',r.compatibilite,'precisions',r.precisions,'fournisseur',case when d.solde_paid_at is not null then r.fournisseur_prive else null end) from public.meca_resultats_fournisseurs r where dossier_id=d.id));
end $$;
