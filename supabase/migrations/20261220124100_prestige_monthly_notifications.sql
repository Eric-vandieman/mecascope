-- These functions are callable only by the service role. Definer privileges allow the
-- existing restricted internal push helpers to enqueue payment notifications.
alter function public.meca_prestige_monthly_paid(uuid,text,text,int,timestamptz,timestamptz) security definer;
alter function public.meca_prestige_monthly_risk(uuid,text) security definer;
