-- =====================================================================
-- Run AFTER the site is deployed. Makes Supabase call your site every
-- minute to close finished lots and charge the winners.
-- 1) Database -> Extensions: enable "pg_cron" and "pg_net"
-- 2) Replace the two values below, then run this in the SQL Editor.
-- =====================================================================

select cron.schedule(
  'close-lots-every-minute',
  '* * * * *',
  $$
  select net.http_post(
    url     := 'https://YOUR-DOMAIN.com/api/cron/close-lots',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET'),
    body    := '{}'::jsonb
  );
  $$
);

-- To check it's running:   select * from cron.job_run_details order by start_time desc limit 10;
-- To stop it:              select cron.unschedule('close-lots-every-minute');
