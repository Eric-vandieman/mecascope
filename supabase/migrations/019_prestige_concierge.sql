alter table public.meca_prestige_members
 add column if not exists privilege_tier text not null default 'classic' check (privilege_tier in ('classic','black_founder','black','gold_founder','gold')),
 add column if not exists privilege_until timestamptz;
alter table public.meca_prestige_concierge
 add column if not exists service_key text,
 add column if not exists details jsonb not null default '{}'::jsonb,
 add column if not exists pricing jsonb not null default '{}'::jsonb;
create or replace function public.meca_prestige_concierge_notify() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform public.meca_push_enqueue('prestige-concierge:'||new.id::text,'nouvelle_demande','unitaire',new.id,'Prestige · '||left(new.service,95),'Nouvelle demande de conciergerie Prestige à consulter.');
 return new;
end $$;
revoke all on function public.meca_prestige_concierge_notify() from public, anon, authenticated;
create trigger meca_prestige_concierge_notification after insert on public.meca_prestige_concierge for each row execute function public.meca_prestige_concierge_notify();
