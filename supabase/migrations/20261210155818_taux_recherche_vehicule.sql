-- New vehicle missions store the agreed percentage. Null keeps the former 1% on historical invoices
-- and permits the previous application revision to finish payments during the deployment.
ALTER TABLE public.meca_factures_directes
 ADD COLUMN vehicule_taux_pct smallint,
 DROP CONSTRAINT meca_factures_vehicule_conditions,
 ADD CONSTRAINT meca_factures_vehicule_conditions CHECK (
   (vehicule_etape IS NULL AND vehicule_taux_pct IS NULL AND vehicule_prix_centimes IS NULL AND vehicule_accord_confirme_le IS NULL)
   OR (vehicule_etape IS NOT NULL AND COALESCE(vehicule_taux_pct,1) IN (1,3)
       AND vehicule_accord_confirme_le IS NOT NULL
       AND (
        (vehicule_etape='vehicule_depart' AND montant_centimes=7900 AND vehicule_prix_centimes IS NULL)
        OR (vehicule_etape='vehicule_solde' AND vehicule_prix_centimes IS NOT NULL
            AND vehicule_prix_centimes BETWEEN 100 AND 1000000000
            AND montant_centimes >= 50
            AND montant_centimes=(vehicule_prix_centimes*COALESCE(vehicule_taux_pct,1)+50)/100-7900)
       ))
 );
