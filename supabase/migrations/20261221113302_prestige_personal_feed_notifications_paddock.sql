-- Personal Circle activity only; no reactions or general feed updates.
alter table public.meca_prestige_push_preferences drop constraint meca_prestige_push_preferences_category_check,
 add constraint meca_prestige_push_preferences_category_check check(category in ('message','radar','gazette','offre','rappel','devis','paiement','inscription','feed_comment','feed_reply','paddock'));
alter table public.meca_client_push_events drop constraint meca_client_push_events_event_type_check,
 add constraint meca_client_push_events_event_type_check check(event_type in ('devis_disponible','piece_trouvee','message_vehicule','prestige_message','prestige_radar','prestige_gazette','prestige_offre','prestige_rappel','prestige_devis','prestige_paiement','prestige_inscription','prestige_feed_comment','prestige_feed_reply','prestige_paddock'));
alter table public.meca_prestige_feed_entries add column reply_to_id uuid references public.meca_prestige_feed_entries(id) on delete set null;
alter table public.meca_prestige_feed_entries add constraint prestige_feed_reply_requires_parent check(reply_to_id is null or parent_id is not null);
create index prestige_feed_reply_to on public.meca_prestige_feed_entries(reply_to_id) where reply_to_id is not null;
create table public.meca_prestige_feed_notifications(
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 actor_id uuid not null references public.meca_prestige_members(user_id) on delete cascade,
 root_id uuid not null references public.meca_prestige_feed_entries(id) on delete cascade,
 entry_id uuid not null references public.meca_prestige_feed_entries(id) on delete cascade,
 category text not null check(category in ('feed_comment','feed_reply')),
 created_at timestamptz not null default now(),read_at timestamptz,
 unique(owner_id,entry_id),check(owner_id<>actor_id)
);
create index prestige_feed_notifications_owner on public.meca_prestige_feed_notifications(owner_id,created_at desc);
create index prestige_feed_notifications_unread on public.meca_prestige_feed_notifications(owner_id) where read_at is null;
create index prestige_feed_notifications_root on public.meca_prestige_feed_notifications(root_id);
create index prestige_feed_notifications_entry on public.meca_prestige_feed_notifications(entry_id);
alter table public.meca_prestige_feed_notifications enable row level security;
revoke all on public.meca_prestige_feed_notifications from public,anon,authenticated;
grant select,insert,update,delete on public.meca_prestige_feed_notifications to service_role;
create or replace function public.meca_prestige_feed_notify() returns trigger language plpgsql security definer set search_path='' as $$
declare recipient uuid; kind text;
begin
 if tg_op='UPDATE' then
  if new.status='hidden' then delete from public.meca_prestige_feed_notifications where root_id=new.id or entry_id=new.id; end if;
  return new;
 end if;
 if new.parent_id is null or new.status<>'published' then return new; end if;
 if new.reply_to_id is null then
  select owner_id into recipient from public.meca_prestige_feed_entries where id=new.parent_id and parent_id is null and status='published';
  kind:='feed_comment';
 else
  select owner_id into recipient from public.meca_prestige_feed_entries where id=new.reply_to_id and parent_id=new.parent_id and status='published';
  kind:='feed_reply';
 end if;
 if recipient is null or recipient=new.owner_id or not exists(select 1 from public.meca_prestige_members where user_id=recipient and status='approved') then return new;end if;
 insert into public.meca_prestige_feed_notifications(owner_id,actor_id,root_id,entry_id,category) values(recipient,new.owner_id,new.parent_id,new.id,kind) on conflict(owner_id,entry_id) do nothing;
 if coalesce((select enabled from public.meca_prestige_push_preferences where owner_id=recipient and category=kind),false) then
  perform public.meca_prestige_member_push(recipient,kind,'feed:'||new.id::text||':'||recipient::text);
 end if;
 return new;
end $$;
revoke all on function public.meca_prestige_feed_notify() from public,anon,authenticated;
create trigger prestige_feed_personal_notification after insert or update of status on public.meca_prestige_feed_entries for each row execute function public.meca_prestige_feed_notify();
-- Only an explicitly opted-in member with actual games on two recent days is eligible.
create or replace function public.meca_prestige_paddock_reminders() returns integer language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'Europe/Paris')::date; recipient uuid; n integer:=0;
begin
 if extract(hour from now() at time zone 'Europe/Paris')<>9 then return 0;end if;
 for recipient in
  select p.owner_id from public.meca_prestige_push_preferences p join public.meca_prestige_members m on m.user_id=p.owner_id and m.status='approved'
  join public.meca_prestige_daily_games g on g.owner_id=p.owner_id and g.day between today-7 and today-1
  where p.category='paddock' and p.enabled
   and exists(select 1 from public.meca_client_push_subscriptions s where s.utilisateur=p.owner_id and s.actif and s.prestige)
   and not exists(select 1 from public.meca_prestige_daily_games a where a.owner_id=p.owner_id and a.day=today)
  group by p.owner_id having count(distinct g.day)>=2
 loop
  perform public.meca_prestige_member_push(recipient,'paddock','paddock:'||today::text||':'||recipient::text);n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function public.meca_prestige_paddock_reminders() from public,anon,authenticated;
-- Two UTC times cover 09:00 Paris including daylight saving; function gates the hour.
select cron.schedule('meca-prestige-paddock-personal','0 7,8 * * *','select public.meca_prestige_paddock_reminders();');
