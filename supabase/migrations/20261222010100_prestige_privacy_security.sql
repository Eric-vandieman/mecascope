create table public.meca_prestige_privacy_requests (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null, kind text not null check(kind in ('access','rectification','deletion','objection')), message text not null default '', status text not null default 'pending' check(status in ('pending','in_progress','completed','rejected')), created_at timestamptz not null default now(), reviewed_at timestamptz, response text);
create unique index meca_privacy_open_request on public.meca_prestige_privacy_requests(owner_id,kind) where status in ('pending','in_progress');
alter table public.meca_prestige_privacy_requests enable row level security;
revoke all on public.meca_prestige_privacy_requests from public,anon,authenticated;
grant select,insert,update on public.meca_prestige_privacy_requests to service_role;
create table public.meca_prestige_security_journal (
 id bigint generated always as identity primary key, actor_id uuid, target_id uuid not null, event_type text not null, event_at timestamptz not null default now(), details jsonb not null default '{}');
alter table public.meca_prestige_security_journal enable row level security;
revoke all on public.meca_prestige_security_journal from public,anon,authenticated;
grant select,insert on public.meca_prestige_security_journal to service_role;
grant usage on sequence public.meca_prestige_security_journal_id_seq to service_role;
create or replace function public.meca_prestige_log_member_status() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status is distinct from old.status then
 insert into meca_prestige_security_journal(actor_id,target_id,event_type,details) values(null,new.user_id,'member_status',jsonb_build_object('previous',old.status,'new',new.status,'decision',new.admission_review->'decision'));
 end if;return new;
end $$;
revoke all on function public.meca_prestige_log_member_status() from public,anon,authenticated;
create trigger meca_prestige_member_status_journal after update of status on public.meca_prestige_members for each row execute function public.meca_prestige_log_member_status();