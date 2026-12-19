create table if not exists public.meca_prestige_market_reports (
  key text primary key,
  vehicle jsonb not null,
  report jsonb,
  updated_at timestamptz,
  attempted_at timestamptz,
  job uuid,
  status text not null default 'queued' check(status in ('queued','running','ready','failed'))
);
alter table public.meca_prestige_market_reports enable row level security;
revoke all on public.meca_prestige_market_reports from anon, authenticated;
grant select,insert,update,delete on public.meca_prestige_market_reports to service_role;
create index if not exists prestige_market_attempt_idx on public.meca_prestige_market_reports(attempted_at);
