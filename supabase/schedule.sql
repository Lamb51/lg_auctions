-- =====================================================================
-- Closes finished lots and charges winners, every minute.
-- The CRON_SECRET is read from Supabase Vault (secret name: cron_secret),
-- so it never appears in SQL. Add it in Dashboard -> Vault with the SAME
-- value as CRON_SECRET in Vercel.
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net;

do $$ begin
  perform cron.unschedule('close-lots-every-minute');
exception when others then null; end $$;

select cron.schedule(
  'close-lots-every-minute',
  '* * * * *',
  $job$
  select net.http_post(
    url     := 'https://lg-auctions.vercel.app/api/cron/close-lots',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || coalesce((select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret' limit 1), 'missing'),
      'Content-Type', 'application/json'),
    body    := '{}'::jsonb
  );
  $job$
);

-- Check it:  select status, return_message, start_time from cron.job_run_details order by start_time desc limit 5;
-- Responses: select status_code, content from net._http_response order by created desc limit 5;
-- Stop it:   select cron.unschedule('close-lots-every-minute');
