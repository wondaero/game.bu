begin;
create extension if not exists pg_cron;
alter table public.pocket_signups alter column network drop not null;

-- Named schedule, daily at 03:00 KST when cron.timezone is GMT.
select cron.schedule('bu-signup-cleanup', '0 18 * * *', $job$
  delete from public.pocket_signups
  where player is null and (
    withdrawn_at <= now() - interval '7 days'
    or (withdrawn_at is null and created_at <= now() - interval '10 minutes')
  );
  update public.pocket_signups set network = null
  where network is not null and created_at <= now() - interval '24 hours';
$job$);
commit;
