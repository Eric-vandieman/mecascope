alter table public.meca_prestige_members add column if not exists public_bio text not null default '' check (char_length(public_bio)<=800);
