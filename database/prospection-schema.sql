-- Isolated prospecting storage; no change to existing customers or invoices.
begin;
create table if not exists mecascope_interne.prospecting_items(
 id uuid primary key default gen_random_uuid(),
 url text not null unique check(length(url) between 10 and 2000),
 title text not null check(length(title)<=200),
 excerpt text not null check(length(excerpt)<=650),
 source text not null check(length(source)<=255),
 indexed_at timestamptz not null,
 date_evidence text not null check(length(date_evidence)<=100),
 budget text check(length(budget)<=100),
 status text not null default 'new' check(status in ('new','contacted','ignored','converted')),
 detected_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists mecascope_interne.prospecting_runs(
 id uuid primary key default gen_random_uuid(),
 started_at timestamptz not null default now(),
 finished_at timestamptz,
 error text,
 added integer not null default 0
);
alter table mecascope_interne.prospecting_items enable row level security;
alter table mecascope_interne.prospecting_runs enable row level security;
revoke all on mecascope_interne.prospecting_items,mecascope_interne.prospecting_runs from public,anon,authenticated;
create index if not exists prospecting_items_status_idx on mecascope_interne.prospecting_items(status,indexed_at desc);
create or replace function public.meca_prospecting_admin(p_action text,p_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not public.meca_push_is_admin() then raise insufficient_privilege; end if;
 if p_action='authorize' then return '{"ok":true}'::jsonb; end if;
 if p_action='status' then
  if p_id is null or p_status is null or p_status not in ('new','contacted','ignored','converted') then raise invalid_parameter_value; end if;
  update mecascope_interne.prospecting_items set status=p_status,updated_at=now() where id=p_id;
  if not found then raise no_data_found; end if;
  return '{"ok":true}'::jsonb;
 end if;
 if p_action is distinct from 'list' then raise invalid_parameter_value; end if;
 return jsonb_build_object(
 'items',(select coalesce(jsonb_agg(to_jsonb(x) order by x.indexed_at desc),'[]'::jsonb) from (select * from mecascope_interne.prospecting_items order by indexed_at desc limit 200)x),
 'counts',(select jsonb_build_object('new',count(*) filter(where status='new'),'recent',count(*) filter(where status='new' and indexed_at>=now()-interval '1 hour'),'contacted',count(*) filter(where status='contacted'),'converted',count(*) filter(where status='converted')) from mecascope_interne.prospecting_items),
 'last_run',(select to_jsonb(x) from mecascope_interne.prospecting_runs x order by started_at desc limit 1));
end $$;
revoke all on function public.meca_prospecting_admin(text,uuid,text) from public,anon,authenticated;
grant execute on function public.meca_prospecting_admin(text,uuid,text) to authenticated;
create or replace function public.meca_prospecting_worker(p_secret text,p_action text,p_run uuid,p_items jsonb,p_error text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare run_id uuid; item record; new_id uuid; n integer:=0;
begin
 if p_secret is null or p_secret='' or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name='meca_push_hook_secret' limit 1) then raise insufficient_privilege; end if;
 perform pg_catalog.pg_advisory_xact_lock(710921510);
 if p_action='claim' then
  -- Avoid simultaneous or repeated API spending, including manual refreshes.
  if exists(select 1 from mecascope_interne.prospecting_runs where started_at>now()-interval '55 minutes') then return '{"run":null}'::jsonb; end if;
  insert into mecascope_interne.prospecting_runs default values returning id into run_id;
  return jsonb_build_object('run',run_id);
 end if;
 if p_action is distinct from 'finish' or p_run is null then raise invalid_parameter_value; end if;
 if not exists(select 1 from mecascope_interne.prospecting_runs where id=p_run and finished_at is null and started_at>now()-interval '15 minutes') then raise invalid_parameter_value; end if;
 if p_error is null then
  for item in select * from jsonb_to_recordset(coalesce(p_items,'[]'::jsonb)) as x(url text,title text,excerpt text,source text,indexed_at timestamptz,date_evidence text,budget text) limit 20 loop
   if item.url is null or item.url not like 'https://%' or item.indexed_at is null or item.indexed_at<now()-interval '3 hours 5 minutes' or item.indexed_at>now()+interval '5 minutes' then continue; end if;
   new_id:=null;
   insert into mecascope_interne.prospecting_items(url,title,excerpt,source,indexed_at,date_evidence,budget)
   values(left(item.url,2000),left(item.title,200),left(item.excerpt,650),left(item.source,255),item.indexed_at,left(item.date_evidence,100),left(item.budget,100))
   on conflict(url) do nothing returning id into new_id;
   if new_id is not null then
    n:=n+1;
    perform public.meca_push_enqueue('prospection:'||new_id::text,'prospection_nouvelle','web',new_id,left(item.title,110),'Piste d’achat indexée récemment — vérifier la publication originale.');
   end if;
  end loop;
 end if;
 update mecascope_interne.prospecting_runs set finished_at=now(),error=left(p_error,200),added=n where id=p_run;
 return jsonb_build_object('added',n,'ok',p_error is null);
end $$;
revoke all on function public.meca_prospecting_worker(text,text,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.meca_prospecting_worker(text,text,uuid,jsonb,text) to anon;
commit;
