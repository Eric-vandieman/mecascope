-- A manual contact does not have to create an account or pay to record a request.
CREATE OR REPLACE FUNCTION public.meca_admin_creer_demande_telephone(
 p_email text,p_contact text,p_telephone text,p_details jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $f$
DECLARE
 e text:=lower(trim(coalesce(p_email,'')));
 contact text:=trim(coalesce(p_contact,''));
 tel text:=trim(coalesce(p_telephone,''));
 d jsonb:=coalesce(p_details,'{}'::jsonb);
 part text:=trim(coalesce(d->>'part',''));
 brand text:=trim(coalesce(d->>'brand',''));
 model text:=trim(coalesce(d->>'model',''));
 vehicle text:=coalesce(d->>'vehicleType','');
 vehicle_year text:=coalesce(d->>'year','');
 vin text:=upper(trim(coalesce(d->>'vin','')));
 area text:=coalesce(d->>'searchZone','');
 client_id uuid;
 new_id uuid;
 new_ref text;
 request_details jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT (
  EXISTS(SELECT 1 FROM mecascope_interne.administrateurs WHERE utilisateur=auth.uid())
  OR EXISTS(SELECT 1 FROM public.meca_admins WHERE user_id=auth.uid())
 ) THEN RAISE EXCEPTION 'Administration réservée' USING errcode='42501'; END IF;
 IF char_length(e)>254 OR e !~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
  OR char_length(contact) NOT BETWEEN 2 AND 120
  OR (tel<>'' AND (tel !~ '^[+0-9 ()-]{8,22}$' OR char_length(regexp_replace(tel,'[^0-9]','','g'))<9))
  OR char_length(brand) NOT BETWEEN 2 AND 75 OR char_length(model) NOT BETWEEN 1 AND 90
  OR char_length(part) NOT BETWEEN 3 AND 140 OR jsonb_typeof(d)<>'object' OR char_length(d::text)>5000
  OR vehicle NOT IN ('automobile','moto','scooter','quad','agricole','collection')
 THEN RAISE EXCEPTION 'Informations de demande incomplètes ou invalides' USING errcode='22023'; END IF;
 IF area NOT IN ('france','monde','europe') THEN
  RAISE EXCEPTION 'Choisissez la zone de recherche' USING errcode='22023';
 END IF;
 IF vehicle_year<>'' THEN
  IF vehicle_year !~ '^[0-9]{4}$' THEN RAISE EXCEPTION 'Année incorrecte' USING errcode='22023'; END IF;
  IF vehicle_year::int NOT BETWEEN (CASE WHEN vehicle='collection' THEN 1886 ELSE 1900 END)
   AND extract(year FROM current_date)::int THEN RAISE EXCEPTION 'Année incorrecte' USING errcode='22023'; END IF;
 END IF;
 IF vin<>'' AND vin !~ '^[A-HJ-NPR-Z0-9]{17}$' THEN RAISE EXCEPTION 'VIN incorrect' USING errcode='22023'; END IF;
 -- Never copy consent, payment state, or internal fields from the caller.
 request_details:=jsonb_build_object(
  'sourceDemande','contact_direct_administration','vehicleType',vehicle,'brand',brand,'model',model,
  'year',vehicle_year,'part',part,'vin',vin,'searchZone',area,
  'notes',left(trim(coalesce(d->>'notes','')),1800),
  'engine',left(trim(coalesce(d->>'engine','')),120),'trim',left(trim(coalesce(d->>'trim','')),120),
  'ref',left(trim(coalesce(d->>'ref','')),75),'gearbox',left(trim(coalesce(d->>'gearbox','')),100),
  'gearbox_ref',left(trim(coalesce(d->>'gearbox_ref','')),100),'fuel',left(trim(coalesce(d->>'fuel','')),40),
  'registration',left(upper(trim(coalesce(d->>'registration',''))),22),
  'colourType',left(trim(coalesce(d->>'colourType','')),40),'colourCode',left(trim(coalesce(d->>'colourCode','')),120),
  'acceptCompatible',CASE WHEN d->>'acceptCompatible'='oui' THEN 'oui' ELSE 'non' END,
  'budget',left(trim(coalesce(d->>'budget','')),16),'urgent',coalesce(d->>'urgent','')='true'
 );
 SELECT id INTO client_id FROM auth.users WHERE lower(email)=e AND raw_user_meta_data->>'profil'='particulier' LIMIT 1;
 new_id:=gen_random_uuid();
 new_ref:='MECA-'||to_char(now(),'YYYYMMDD')||'-'||upper(left(replace(new_id::text,'-',''),8));
 INSERT INTO public.meca_demandes_unitaires(id,reference,contact,email,telephone,particulier_id,details,statut,mode_paiement,urgent)
 VALUES(new_id,new_ref,contact,e,nullif(tel,''),client_id,request_details,'deposee','empreinte',coalesce(d->>'urgent','')='true');
 RETURN jsonb_build_object('ok',true,'id',new_id,'reference',new_ref,'statut','deposee');
END $f$;
REVOKE ALL ON FUNCTION public.meca_admin_creer_demande_telephone(text,text,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.meca_admin_creer_demande_telephone(text,text,text,jsonb) TO authenticated;
