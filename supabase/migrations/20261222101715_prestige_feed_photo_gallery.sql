alter table public.meca_prestige_feed_entries
 add column if not exists extra_images text[] not null default '{}'::text[],
 add column if not exists photo_count integer generated always as (case when image is null then 0 else 1+cardinality(extra_images) end) stored;
alter table public.meca_prestige_feed_entries add constraint prestige_feed_extra_images_bounds check (
 cardinality(extra_images)<=3 and (cardinality(extra_images)=0 or (image is not null and parent_id is null and category='photo')) and array_position(extra_images,null) is null and octet_length(array_to_string(extra_images,''))<=2100000
);
create or replace function public.meca_prestige_feed_extra_photo(p_entry uuid,p_index integer)
returns text language sql stable security invoker set search_path='' as $$
 select e.extra_images[p_index] from public.meca_prestige_feed_entries e
 join public.meca_prestige_members m on m.user_id=e.owner_id and m.status='approved'
 where e.id=p_entry and e.status='published' and e.parent_id is null and p_index between 1 and 3;
$$;
revoke all on function public.meca_prestige_feed_extra_photo(uuid,integer) from public,anon,authenticated;
grant execute on function public.meca_prestige_feed_extra_photo(uuid,integer) to service_role;
