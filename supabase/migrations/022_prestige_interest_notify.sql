create function public.meca_prestige_interest_notify() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform public.meca_push_enqueue('prestige-interest:'||new.id::text,'nouvelle_demande','unitaire',new.id,'Prestige · Off Market','Nouvelle prise de contact confidentielle à consulter.');
 return new;
end $$;
create trigger meca_prestige_member_interest_notify after insert on public.meca_prestige_interests for each row execute function public.meca_prestige_interest_notify();
create trigger meca_prestige_buyer_interest_notify after insert on public.meca_prestige_buyer_requests for each row execute function public.meca_prestige_interest_notify();
revoke all on function public.meca_prestige_interest_notify() from public,anon,authenticated;
