create table public.meca_prestige_rounds (
 week date primary key,
 content jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create table public.meca_prestige_ballots (
 week date not null references public.meca_prestige_rounds(week) on delete cascade,
 kind text not null check (kind in ('duel','collection','quiz')),
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 choice text not null check (char_length(choice) between 1 and 80),
 created_at timestamptz not null default now(),
 primary key(week,kind,owner_id)
);
alter table public.meca_prestige_rounds enable row level security;
alter table public.meca_prestige_ballots enable row level security;
revoke all on public.meca_prestige_rounds, public.meca_prestige_ballots from public,anon,authenticated;
grant select,insert,update,delete on public.meca_prestige_rounds, public.meca_prestige_ballots to service_role;
