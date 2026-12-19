begin;
create table if not exists public.meca_prestige_newsletter_subscribers (
 owner_id uuid primary key references public.meca_prestige_members(user_id) on delete cascade,
 subscribed boolean not null default false,
 updated_at timestamptz not null default now()
);
alter table public.meca_prestige_newsletter_subscribers enable row level security;
revoke all on public.meca_prestige_newsletter_subscribers from public,anon,authenticated;
grant select,insert,update,delete on public.meca_prestige_newsletter_subscribers to service_role;
commit;