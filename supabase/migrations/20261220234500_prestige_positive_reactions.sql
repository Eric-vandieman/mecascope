alter table public.meca_prestige_feed_reactions add column reaction text not null default 'like' check (reaction in ('like','love','bravo','wow'));
