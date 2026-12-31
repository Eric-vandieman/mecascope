-- Allow a Prestige application without a vehicle or ownership documents.
-- Only service_role may execute these RPCs; the API authenticates the applicant.
create or replace function public.meca_prestige_apply_v4(p_uid uuid,p_name text,p_email text,p_pseudo text,p_city text,p_interests text,p_details jsonb,p_phone text,p_profession text,p_visibility text,p_owner text,p_avatar uuid)
returns uuid language plpgsql security invoker set search_path to public, pg_temp as $$
declare cid uuid;
begin
 if coalesce(trim(p_phone),'')='' or coalesce(trim(p_email),'')='' or p_avatar is null then raise exception 'Coordonnées et photo obligatoires'; end if;
 insert into public.meca_prestige_members(user_id,full_name,email,pseudo,city,interests,charter_version,admission_phone,admission_profession,name_visibility,admission_owner,avatar_key,admission_review)
 values(p_uid,p_name,p_email,p_pseudo,p_city,p_interests,'2026-12-prestige-v2',p_phone,p_profession,p_visibility,p_owner,p_avatar,jsonb_build_object('discovery_charter_accepted_at',now()));
 if p_details is not null then
  if coalesce(trim(p_details->>'brand'),'')='' or coalesce(trim(p_details->>'model'),'')='' or coalesce(trim(p_details->>'year'),'')='' then raise exception 'Véhicule incomplet'; end if;
  insert into public.meca_prestige_cars(owner_id,intent,details,status) values(p_uid,'collection',p_details,'draft') returning id into cid;
  update public.meca_prestige_members set admission_car_id=cid where user_id=p_uid;
 end if;
 return cid;
end $$;
revoke all on function public.meca_prestige_apply_v4(uuid,text,text,text,text,text,jsonb,text,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.meca_prestige_apply_v4(uuid,text,text,text,text,text,jsonb,text,text,text,text,uuid) to service_role;
create or replace function public.meca_prestige_declare_first_car(p_uid uuid,p_details jsonb,p_owner text)
returns uuid language plpgsql security invoker set search_path to public, pg_temp as $$
declare cid uuid; m public.meca_prestige_members%rowtype;
begin
 select * into m from public.meca_prestige_members where user_id=p_uid for update;
 if not found or m.status<>'pending' or m.admission_car_id is not null then raise exception 'Déclaration indisponible'; end if;
 if coalesce(trim(p_details->>'brand'),'')='' or coalesce(trim(p_details->>'model'),'')='' or coalesce(trim(p_details->>'year'),'')='' then raise exception 'Véhicule incomplet'; end if;
 insert into public.meca_prestige_cars(owner_id,intent,details,status) values(p_uid,'collection',p_details,'draft') returning id into cid;
 update public.meca_prestige_members set admission_car_id=cid,admission_owner=p_owner where user_id=p_uid;
 return cid;
end $$;
revoke all on function public.meca_prestige_declare_first_car(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.meca_prestige_declare_first_car(uuid,jsonb,text) to service_role;
