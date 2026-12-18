alter table public.meca_prestige_members add column admission_car_id uuid references public.meca_prestige_cars(id) on delete set null;
alter table public.meca_prestige_members add column admission_verified_at timestamptz;
create function public.meca_prestige_apply_v2(p_uid uuid,p_name text,p_email text,p_pseudo text,p_city text,p_interests text,p_details jsonb)
returns uuid language plpgsql security invoker set search_path=public,pg_temp as $$
declare cid uuid;
begin
 if coalesce(trim(p_details->>'brand'),'')='' or coalesce(trim(p_details->>'model'),'')='' or coalesce(trim(p_details->>'year'),'')='' then raise exception 'Premier véhicule obligatoire'; end if;
 insert into public.meca_prestige_members(user_id,full_name,email,pseudo,city,interests,charter_version) values(p_uid,p_name,p_email,p_pseudo,p_city,p_interests,'2026-12-prestige-v2');
 insert into public.meca_prestige_cars(owner_id,intent,details,status) values(p_uid,'collection',p_details,'draft') returning id into cid;
 update public.meca_prestige_members set admission_car_id=cid where user_id=p_uid;
 return cid;
end $$;
revoke all on function public.meca_prestige_apply_v2(uuid,text,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.meca_prestige_apply_v2(uuid,text,text,text,text,text,jsonb) to service_role;
create function public.meca_prestige_admission_guard() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
begin
 if new.status='approved' and (tg_op='INSERT' or old.status is distinct from 'approved') then
   if new.admission_verified_at is null or new.admission_car_id is null or not exists(select 1 from public.meca_prestige_cars c where c.id=new.admission_car_id and c.owner_id=new.user_id and c.status not in ('withdrawn','rejected')) or not exists(select 1 from public.meca_prestige_files f where f.owner_id=new.user_id and f.kind='identity') or not exists(select 1 from public.meca_prestige_files f where f.owner_id=new.user_id and f.car_id=new.admission_car_id and f.kind='registration') then
     raise exception 'Admission Prestige : véhicule, identité, carte grise et validation du titulaire requis';
   end if;
 end if;
 return new;
end $$;
revoke all on function public.meca_prestige_admission_guard() from public,anon,authenticated;
grant execute on function public.meca_prestige_admission_guard() to service_role;
create trigger meca_prestige_require_ownership before insert or update of status on public.meca_prestige_members for each row execute function public.meca_prestige_admission_guard();
