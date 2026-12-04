-- Keep only two weeks of DM processing metadata. Message bodies are not stored here.
create extension if not exists pg_cron;

create index if not exists instagram_dm_events_created_at_idx
  on public.instagram_dm_events (created_at);

select cron.schedule(
  'instagram-dm-retention',
  '0 * * * *',
  $job$
    delete from public.instagram_dm_events
      where created_at < now() - interval '14 days';
    delete from cron.job_run_details
      where jobid = (select jobid from cron.job where jobname = 'instagram-dm-retention')
        and end_time < now() - interval '14 days';
  $job$
);
