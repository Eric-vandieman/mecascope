begin;
create table if not exists public.meca_prestige_vehicle_reactions (
 car_id uuid not null references public.meca_prestige_cars(id) on delete cascade,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 reaction text not null check (reaction in ('like','bravo','wow','heart')),
 primary key(car_id,owner_id)
);
create table if not exists public.meca_prestige_vehicle_comments (
 id uuid primary key default gen_random_uuid(),
 car_id uuid not null references public.meca_prestige_cars(id) on delete cascade,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 comment text not null check (char_length(comment) between 1 and 800),
 created_at timestamptz not null default now()
);
create index if not exists prestige_vehicle_comments_car on public.meca_prestige_vehicle_comments(car_id,created_at desc);
create index if not exists prestige_vehicle_comments_owner on public.meca_prestige_vehicle_comments(owner_id,created_at desc);
alter table public.meca_prestige_vehicle_reactions enable row level security;
alter table public.meca_prestige_vehicle_comments enable row level security;
revoke all on public.meca_prestige_vehicle_reactions, public.meca_prestige_vehicle_comments from public, anon, authenticated;
grant select,insert,update,delete on public.meca_prestige_vehicle_reactions,public.meca_prestige_vehicle_comments to service_role;
alter table public.meca_prestige_cars add column if not exists first_sale_published_at timestamptz;
update public.meca_prestige_cars set first_sale_published_at=coalesce(published_at,created_at) where intent='sale' and first_sale_published_at is null and (status='published' or published_at is not null);
create or replace function public.meca_prestige_first_sale_timestamp() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and old.first_sale_published_at is not null then new.first_sale_published_at := old.first_sale_published_at;
 elsif new.intent='sale' and new.status='published' then new.first_sale_published_at := coalesce(new.published_at,now()); end if;
 return new;
end $$;
revoke all on function public.meca_prestige_first_sale_timestamp() from public,anon,authenticated;
create trigger meca_prestige_first_sale_timestamp before insert or update on public.meca_prestige_cars for each row execute function public.meca_prestige_first_sale_timestamp();
alter table public.meca_prestige_files add constraint meca_prestige_files_kind_v2 check(kind in ('identity','registration','history','maintenance','photo','other','video'));
alter table public.meca_prestige_files drop constraint meca_prestige_files_kind_check;
update storage.buckets set allowed_mime_types=array_append(allowed_mime_types,'video/mp4') where id='meca-prestige-private' and not ('video/mp4'=any(allowed_mime_types));
commit;