-- La relance et la clôture des dossiers restent manuelles.
-- Conserver la fonction comme opération neutre pour d'éventuels anciens appels.
create or replace function public.meca_cloturer_devis_inactifs_48h()
returns integer
language sql
security definer
set search_path to ''
as $$ select 0 $$;

do $$
declare
  job record;
  trigger_name text;
  paused_triggers text[];
begin
  for job in
    select jobid from cron.job
    where jobname = 'mecascope-cloture-devis-48h' and active
  loop
    perform cron.alter_job(job.jobid, active := false);
  end loop;

  -- Restaurer le dossier sans republier le devis ni renvoyer de notification.
  lock table public.meca_demandes_unitaires in share row exclusive mode;
  select array_agg(tgname::text) into paused_triggers
  from pg_catalog.pg_trigger
  where tgrelid = 'public.meca_demandes_unitaires'::regclass
    and tgenabled = 'O'
    and tgname in ('meca_client_push_on_quote_result','meca_push_unitaires_update','meca_sync_proposition_messagerie');
  foreach trigger_name in array coalesce(paused_triggers, array[]::text[]) loop
    execute format('alter table public.meca_demandes_unitaires disable trigger %I', trigger_name);
  end loop;

  update public.meca_demandes_unitaires
  set statut = cloture_admin_statut_avant,
      cloture_admin_le = null,
      cloture_admin_motif = null,
      cloture_admin_automatique = false,
      cloture_admin_statut_avant = null,
      modifie_le = now()
  where cloture_admin_le is not null and cloture_admin_automatique is true and supprime_admin_le is null and cloture_admin_motif = 'Clôture automatique : 48 h après ouverture détectée du dernier e-mail de proposition, sans réponse du client'
    and statut = 'annulee'
    and cloture_admin_statut_avant = 'devis_envoye'
    and devis_decision = 'en_attente'
    and initial_paid_at is null and solde_paid_at is null and initial_session is null
    and (empreinte_statut is null or empreinte_statut not in ('autorisee','capturee','en_cours','requires_capture'));

  foreach trigger_name in array coalesce(paused_triggers, array[]::text[]) loop
    execute format('alter table public.meca_demandes_unitaires enable trigger %I', trigger_name);
  end loop;
end
$$;
