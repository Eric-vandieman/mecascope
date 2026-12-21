create table public.meca_prestige_admin_documents (
 id uuid primary key default gen_random_uuid(),
 kind text not null check (kind in ('form','quote','invoice','deposit','balance','credit','proforma','receipt')),
 title text not null check (char_length(title) between 1 and 200),
 payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload)='object'),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.meca_prestige_admin_documents enable row level security;
revoke all on public.meca_prestige_admin_documents from public,anon,authenticated;
grant select,insert,update,delete on public.meca_prestige_admin_documents to service_role;
create index meca_prestige_admin_documents_updated_idx on public.meca_prestige_admin_documents(updated_at desc);
