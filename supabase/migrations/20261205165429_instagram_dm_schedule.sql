-- Queue metadata only. Message bodies remain on Instagram.
alter table public.instagram_dm_events drop constraint instagram_dm_events_status_check;
alter table public.instagram_dm_events add constraint instagram_dm_events_status_check
  check (status in ('queued', 'processing', 'sending', 'sent', 'failed', 'unknown', 'cancelled', 'expired'));
alter table public.instagram_dm_events add column retry_after timestamptz;

create index instagram_dm_events_queued_idx
  on public.instagram_dm_events (received_at, sender_id)
  where status = 'queued';

alter table public.instagram_dm_control
  add column enabled_at timestamptz;
update public.instagram_dm_control set enabled_at = now() where enabled;

create function public.set_instagram_dm_enabled_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.enabled is distinct from old.enabled then
    new.enabled_at := case when new.enabled then now() else null end;
  else
    new.enabled_at := old.enabled_at;
  end if;
  return new;
end;
$$;

revoke all on function public.set_instagram_dm_enabled_at() from public, anon, authenticated;
create trigger set_instagram_dm_enabled_at
  before update on public.instagram_dm_control
  for each row execute function public.set_instagram_dm_enabled_at();

-- Claim all messages from one sender that were waiting at the batch time.
create function public.claim_instagram_dm_batch(p_cutoff timestamptz)
returns table(message_id text, sender_id text, instagram_account_id text, received_at timestamptz)
language plpgsql security invoker set search_path = '' as $$
declare
  chosen record;
begin
  update public.instagram_dm_events as e set status = 'queued', updated_at = now()
   where e.status = 'processing' and e.updated_at < now() - interval '3 minutes';
  -- A worker may have stopped after sending. Never resend an uncertain delivery.
  update public.instagram_dm_events as e set status = 'unknown', updated_at = now()
   where e.status = 'sending' and e.updated_at < now() - interval '5 minutes';
  update public.instagram_dm_events as e set status = 'expired', updated_at = now()
   where e.status = 'queued' and e.received_at <= now() - interval '24 hours';

  select e.sender_id, e.instagram_account_id into chosen
    from public.instagram_dm_events as e
    where e.status = 'queued' and e.created_at <= p_cutoff
      and e.received_at <= p_cutoff
      and (e.retry_after is null or e.retry_after <= now())
      and not exists (select 1 from public.instagram_dm_events as busy
        where busy.sender_id = e.sender_id and busy.instagram_account_id = e.instagram_account_id
          and busy.status in ('processing', 'sending'))
    order by e.received_at
    for update of e skip locked limit 1;
  if not found then return; end if;
  if not pg_try_advisory_xact_lock(hashtextextended(chosen.instagram_account_id || ':' || chosen.sender_id, 0)) then return; end if;

  update public.instagram_dm_events as e set status = 'processing', updated_at = now(), retry_after = null
   where e.sender_id = chosen.sender_id and e.instagram_account_id = chosen.instagram_account_id
     and e.status = 'queued' and e.created_at <= p_cutoff and e.received_at <= p_cutoff;

  return query select e.message_id, e.sender_id, e.instagram_account_id, e.received_at
    from public.instagram_dm_events as e
   where e.sender_id = chosen.sender_id and e.instagram_account_id = chosen.instagram_account_id
     and e.status = 'processing' and e.created_at <= p_cutoff and e.received_at <= p_cutoff
   order by e.received_at desc limit 1;
end;
$$;
revoke all on function public.claim_instagram_dm_batch(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_instagram_dm_batch(timestamptz) to service_role;

-- Each day gets one immutable set of random reply times.
create table public.instagram_dm_schedule_slots (
  day date not null,
  slot smallint not null check (slot between 0 and 4),
  scheduled_at timestamptz not null,
  primary key (day, slot)
);
alter table public.instagram_dm_schedule_slots enable row level security;
revoke all on public.instagram_dm_schedule_slots from public, anon, authenticated;
grant select, insert on public.instagram_dm_schedule_slots to service_role;
grant select on public.instagram_dm_schedule_slots to authenticated;
create policy "Admins can read Instagram reply times" on public.instagram_dm_schedule_slots
  for select to authenticated using ((select public.is_admin()));

-- Generated separately in each database; never exposed to browser roles.
create table public.instagram_dm_scheduler_secret (
  id boolean primary key default true check (id),
  -- Explicitly bind the destination after deployment. An unconfigured database makes no requests.
  project_ref text check (project_ref ~ '^[a-z0-9]{20}$'),
  secret text not null
);
alter table public.instagram_dm_scheduler_secret enable row level security;
revoke all on public.instagram_dm_scheduler_secret from public, anon, authenticated;
grant select on public.instagram_dm_scheduler_secret to service_role;
insert into public.instagram_dm_scheduler_secret (id, secret)
values (true, gen_random_uuid()::text || gen_random_uuid()::text);

create extension if not exists pg_net with schema extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

-- Bind the signature to one task and timestamp. pg_net never receives the long-lived secret.
create or replace function private.dispatch_instagram_job(p_job text)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  stamp text := floor(extract(epoch from now()))::bigint::text;
begin
  if p_job is null or p_job not in ('dm','collaboration') then raise exception 'Invalid Instagram task'; end if;
  perform net.http_post(
    url := 'https://' || project_ref || '.supabase.co/functions/v1/instagram-dm',
    headers := jsonb_build_object(
      'Content-Type', 'application/json', 'x-mompik-job', p_job,
      'x-mompik-scheduler-key', stamp || ':sha256=' ||
        encode(extensions.hmac(p_job || ':' || stamp, secret, 'sha256'), 'hex')
    ),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  ) from public.instagram_dm_scheduler_secret where id and project_ref is not null;
end;
$$;
revoke all on function private.dispatch_instagram_job(text) from public, anon, authenticated, service_role;

select cron.schedule(
  'instagram-dm-scheduler', '* 0-14,23 * * *',
  $job$ select private.dispatch_instagram_job('dm'); $job$
);

select cron.schedule(
  'instagram-dm-scheduler-cleanup', '20 * * * *',
  $job$
    delete from public.instagram_dm_schedule_slots where day < (now() at time zone 'Asia/Seoul')::date - 14;
    delete from cron.job_run_details
      where jobid in (select jobid from cron.job where jobname in ('instagram-dm-scheduler', 'instagram-dm-scheduler-cleanup'))
        and end_time < now() - interval '14 days';
  $job$
);
