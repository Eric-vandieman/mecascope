-- Keep previously issued quotes valid. Expand the mode and amount checks only.
ALTER TABLE public.meca_demandes_unitaires
 DROP CONSTRAINT IF EXISTS meca_mode_paiement_valid,
 ADD CONSTRAINT meca_mode_paiement_valid CHECK(mode_paiement IN ('acompte_solde','empreinte','paiement_direct')),
 DROP CONSTRAINT meca_devis_acompte_inferieur_total,
 ADD CONSTRAINT meca_devis_acompte_inferieur_total CHECK (
  (devis_total_personnalise_centimes IS NULL AND devis_acompte_personnalise_centimes IS NULL)
  OR (devis_total_personnalise_centimes IS NOT NULL AND devis_acompte_personnalise_centimes IS NOT NULL
      AND devis_acompte_personnalise_centimes<devis_total_personnalise_centimes)
  OR (mode_paiement='empreinte' AND COALESCE(details->>'_meca_human_hold_v1','')='true'
      AND COALESCE(devis_total_personnalise_centimes,0) IN (3990,6990) AND devis_acompte_personnalise_centimes IS NULL)
  OR (mode_paiement='paiement_direct' AND COALESCE(devis_total_personnalise_centimes,0) BETWEEN 1900 AND 200000
      AND devis_acompte_personnalise_centimes IS NULL)
 );
