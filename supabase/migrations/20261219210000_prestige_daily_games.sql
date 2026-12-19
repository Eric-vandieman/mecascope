create table if not exists public.meca_prestige_daily_games (
 day date not null,
 kind text not null check (kind in ('duel','mystery','mechanics','chronology','detective')),
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 choice smallint not null check (choice between 0 and 2 and (kind <> 'duel' or choice <= 1)),
 created_at timestamptz not null default now(),
 primary key(day,kind,owner_id)
);
alter table public.meca_prestige_daily_games enable row level security;
revoke all on public.meca_prestige_daily_games from public, anon, authenticated;
grant select,insert on public.meca_prestige_daily_games to service_role;
