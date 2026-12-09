ALTER TABLE public.meca_factures_directes
 ADD COLUMN IF NOT EXISTS vehicule_etape text,
 ADD COLUMN IF NOT EXISTS vehicule_prix_centimes bigint,
 ADD COLUMN IF NOT EXISTS vehicule_accord_confirme_le timestamptz;
ALTER TABLE public.meca_factures_directes
 ADD CONSTRAINT meca_factures_vehicule_conditions CHECK (
   (vehicule_etape IS NULL AND vehicule_prix_centimes IS NULL AND vehicule_accord_confirme_le IS NULL)
   OR (vehicule_etape IS NOT NULL AND vehicule_etape='vehicule_depart' AND montant_centimes=7900 AND vehicule_prix_centimes IS NULL AND vehicule_accord_confirme_le IS NOT NULL)
   OR (vehicule_etape IS NOT NULL AND vehicule_etape='vehicule_solde' AND vehicule_prix_centimes IS NOT NULL
       AND vehicule_prix_centimes BETWEEN 794950 AND 1000000000
       AND montant_centimes=(vehicule_prix_centimes+50)/100-7900 AND vehicule_accord_confirme_le IS NOT NULL)
 );
CREATE UNIQUE INDEX meca_factures_vehicule_etape_unique ON public.meca_factures_directes(dossier_id,vehicule_etape)
 WHERE vehicule_etape IS NOT NULL AND statut NOT IN ('void','uncollectible');
