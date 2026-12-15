alter table mecascope_interne.publications_avis_client
 add column if not exists notes_accord_telephone_facture uuid,
 add column if not exists notes_accord_telephone_enregistre_le timestamptz;
comment on column mecascope_interne.publications_avis_client.notes_accord_telephone_facture is
 'Accord téléphonique attesté par le responsable de Mécascope pour publier uniquement les deux notes de cette facture, sans modifier la réponse d’origine.';
comment on column mecascope_interne.publications_avis_client.notes_accord_telephone_enregistre_le is
 'Date d’enregistrement de cette attestation (pas la date de l’appel).';
CREATE OR REPLACE FUNCTION mecascope_interne.projeter_avis_public(r meca_avis_facturation, d jsonb)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 select jsonb_build_object(
  'name',case when first_name !~ '^[[:alpha:]À-ÿ-]+$' then 'Client Mécascope'
   else first_name||case when length(first_name)=1 then '.' else '' end||
    case when initial ~ '^[[:alpha:]À-ÿ]$' then ' '||upper(initial)||'.' else '' end end,
  'comment',r.commentaire,
  'category',coalesce(d->>'_meca_intake_kind','part'),
  'quality',case when expanded or telephone then r.qualite end,
  'relation',case when expanded or telephone then r.relation end,
  'recommendation',case when expanded then r.recommander end,
  'piece',case when coalesce(d->>'_meca_intake_kind','part')='part' then
    case lower(btrim(d->>'part'))
     when 'boîte auto' then 'Boîte de vitesses automatique'
     when 'boîte automatique' then 'Boîte de vitesses automatique'
     when 'boîte de vitesses automatique' then 'Boîte de vitesses automatique'
     when 'boîte manuelle' then 'Boîte de vitesses manuelle'
     when 'moteur' then 'Moteur'
     when 'radiateur' then 'Radiateur'
     when 'embrayage' then 'Embrayage'
     when 'alternateur' then 'Alternateur'
     when 'démarreur' then 'Démarreur'
    end end,
  'vehicle',case when length(trim(d->>'brand')) between 2 and 24 and length(trim(d->>'model')) between 1 and 28
   and trim(d->>'brand') ~ '^[[:alpha:]À-ÿ][-[:alpha:]À-ÿ ]+$' and trim(d->>'model') ~ '^[[:alnum:]À-ÿ][-[:alnum:]À-ÿ .]*$'
   and mecascope_interne.avis_texte_publicable(trim(d->>'brand')||' '||trim(d->>'model'))
   then trim(d->>'brand')||' '||trim(d->>'model') end
 )
 from (select split_part(btrim(r.prenom_public),' ',1) first_name,btrim(r.initiale_publique) initial,
  r.accord_version='mecascope-avis-2026-12-15-v2' expanded,
  exists(select 1 from mecascope_interne.publications_avis_client p
   where p.dossier_id=r.dossier_id and p.notes_accord_telephone_facture=r.facture_id
     and p.notes_accord_telephone_enregistre_le is not null
     and p.retire_le is null and r.accord_publication
     and r.accord_version='mecascope-avis-2026-12-14-v1') telephone) x;
$function$;
