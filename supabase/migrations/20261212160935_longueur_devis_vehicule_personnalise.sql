-- Only new interactive vehicle quotes can include the full editable criteria and
-- locked contractual wording. All other proposal families retain their limit.
alter table public.meca_demandes_unitaires
 drop constraint meca_proposition_texte_length,
 add constraint meca_proposition_texte_length check (
  proposition_texte is null or char_length(proposition_texte) <=
   case when details->>'_meca_intake_kind'='vehicle' and details->>'_meca_devis_interactif'='true'
    then 6300 else 2800 end
 ) not valid;
alter table public.meca_demandes_unitaires
 validate constraint meca_proposition_texte_length;
