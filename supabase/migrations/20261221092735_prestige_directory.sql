create table public.meca_prestige_directory (
 owner_id uuid primary key references public.meca_prestige_members(user_id) on delete cascade,
 company text not null check(char_length(company) between 2 and 150),
 profession text not null check(char_length(profession) between 2 and 150),
 sector text not null check(char_length(sector) between 2 and 100),
 city text not null check(char_length(city) <= 150),
 description text not null check(char_length(description) between 10 and 2000),
 website text not null check(char_length(website) <= 500),
 keywords text not null default '' check(char_length(keywords)<=300),
 status text not null default 'pending' check(status in ('pending','published','rejected')),
 updated_at timestamptz not null default now()
);
create index prestige_directory_status on public.meca_prestige_directory(status);
alter table public.meca_prestige_directory enable row level security;
revoke all on public.meca_prestige_directory from public, anon, authenticated;
grant select,insert,update,delete on public.meca_prestige_directory to service_role;
