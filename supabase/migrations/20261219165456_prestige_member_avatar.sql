alter table public.meca_prestige_members add column if not exists avatar_key uuid;
comment on column public.meca_prestige_members.avatar_key is 'Opaque key for an optional member avatar stored in the private Prestige bucket; accessed only via authenticated server API.';
