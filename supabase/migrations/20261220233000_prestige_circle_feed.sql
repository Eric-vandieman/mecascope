create table public.meca_prestige_feed_entries (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 parent_id uuid references public.meca_prestige_feed_entries(id) on delete cascade,
 category text not null check(category in ('discussion','photo','vehicle','entraide')),
 body text not null check(char_length(body)<=3000),
 image text check(image is null or char_length(image)<=700000),
 has_image boolean generated always as (image is not null) stored,
 vehicle_id uuid references public.meca_prestige_cars(id) on delete set null,
 status text not null default 'published' check(status in ('published','hidden')),
 created_at timestamptz not null default now()
);
create index prestige_feed_recent on public.meca_prestige_feed_entries(created_at desc) where parent_id is null;
create index prestige_feed_member on public.meca_prestige_feed_entries(owner_id,created_at desc);
create index prestige_feed_parent on public.meca_prestige_feed_entries(parent_id);
create table public.meca_prestige_feed_reactions (
 entry_id uuid not null references public.meca_prestige_feed_entries(id) on delete cascade,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 primary key(entry_id,owner_id)
);
create table public.meca_prestige_feed_reports (
 entry_id uuid not null references public.meca_prestige_feed_entries(id) on delete cascade,
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 reason text not null check(reason in ('commercial','privacy','abuse','other')),
 created_at timestamptz not null default now(),
 primary key(entry_id,owner_id)
);
do $$ declare t text; begin
 foreach t in array array['meca_prestige_feed_entries','meca_prestige_feed_reactions','meca_prestige_feed_reports'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 execute format('grant select,insert,update,delete on public.%I to service_role',t);
 end loop; end $$;