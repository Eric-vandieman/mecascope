alter table public.meca_prestige_ballots drop constraint meca_prestige_ballots_kind_check;
alter table public.meca_prestige_ballots add constraint meca_prestige_ballots_kind_check check (kind in ('duel','collection','quiz','photo'));
