-- Run only after the production endpoint has been verified.
-- Reuse existing Vault secret; never expose or copy its value.
select cron.schedule('meca-prospection-hourly','0 * * * *',$job$
select net.http_post(
 url:='https://mecascope-administration.vercel.app/api/reporting',
 body:=jsonb_build_object('action','prospecting_cron'),
 headers:=jsonb_build_object('Content-Type','application/json','X-Meca-Push-Secret',(select decrypted_secret from vault.decrypted_secrets where name='meca_push_hook_secret' limit 1)),
 timeout_milliseconds:=45000
) where exists(select 1 from vault.decrypted_secrets where name='meca_push_hook_secret');
$job$);
