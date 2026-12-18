-- Prestige: no public API access, all operations through authenticated server handlers.
create table public.meca_prestige_members (
 user_id uuid primary key references auth.users(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','approved','rejected','suspended')),
 full_name text not null, email text not null, pseudo text not null, city text not null default '', interests text not null,
 charter_version text not null, created_at timestamptz not null default now(), reviewed_at timestamptz
);
create table public.meca_prestige_cars (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 intent text not null check(intent in ('collection','considering','sale')),
 details jsonb not null default '{}', public_details jsonb not null default '{}',
 status text not null default 'draft' check(status in ('draft','pending','published','rejected','withdrawn')),
 created_at timestamptz not null default now()
);
create table public.meca_prestige_files (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 car_id uuid references public.meca_prestige_cars(id) on delete cascade,
 kind text not null check(kind in ('identity','registration','history','maintenance','photo','other')),
 object_path text not null unique, mime text not null, approved_photo boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.meca_prestige_searches (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 details jsonb not null, public_details jsonb not null default '{}',
 status text not null default 'pending' check(status in ('pending','published','rejected','withdrawn')),
 created_at timestamptz not null default now()
);
create table public.meca_prestige_posts (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 parent_id uuid references public.meca_prestige_posts(id) on delete cascade,
 category text not null, original text not null, masked text not null, published_text text,
 flagged boolean not null default false, status text not null default 'pending' check(status in ('pending','published','rejected')),
 created_at timestamptz not null default now()
);
create table public.meca_prestige_interests (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 car_id uuid references public.meca_prestige_cars(id), search_id uuid references public.meca_prestige_searches(id),
 reason text not null, status text not null default 'pending', created_at timestamptz not null default now(),
 check ((car_id is not null) <> (search_id is not null))
);
do $$ declare t text; begin
 foreach t in array array['meca_prestige_members','meca_prestige_cars','meca_prestige_files','meca_prestige_searches','meca_prestige_posts','meca_prestige_interests'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to service_role',t);
 end loop; end $$;
create index prestige_cars_owner on public.meca_prestige_cars(owner_id);
create index prestige_files_owner on public.meca_prestige_files(owner_id);
create index prestige_files_car on public.meca_prestige_files(car_id);
create index prestige_searches_owner on public.meca_prestige_searches(owner_id);
create index prestige_posts_parent on public.meca_prestige_posts(parent_id);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('meca-prestige-private','meca-prestige-private',false,2621440,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict(id) do nothing;
-- No storage policy for public or authenticated: server verifies ownership and uses service role.
-- Even if another app adds a broad permissive storage policy, this bucket is server-only.
create policy prestige_server_only on storage.objects as restrictive for all to anon,authenticated
using (bucket_id <> 'meca-prestige-private') with check (bucket_id <> 'meca-prestige-private');

-- Seed only the already verified administrator; no new privileged login.
insert into public.meca_prestige_members(user_id,status,full_name,email,pseudo,city,interests,charter_version,reviewed_at)
select u.id,'approved','Administration Mécascope',u.email,'Mécascope','Le Mans','Administration du Cercle','2026-12-prestige-v1',now()
from mecascope_interne.administrateurs a join auth.users u on u.id=a.utilisateur where u.email_confirmed_at is not null and u.email is not null
on conflict(user_id) do nothing;
