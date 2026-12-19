create table public.meca_prestige_daily_answers(
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 day date not null, choice int not null check(choice between 0 and 2),
 primary key(owner_id,day)
);
alter table public.meca_prestige_daily_answers enable row level security;
revoke all on public.meca_prestige_daily_answers from public,anon,authenticated;
grant select,insert on public.meca_prestige_daily_answers to service_role;
