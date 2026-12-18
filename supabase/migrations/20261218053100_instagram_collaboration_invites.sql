-- Only administrators can enable public acceptance. The worker can update status but cannot enable itself.
create table public.instagram_collab_control (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  last_tick_at timestamptz,
  last_checked_at timestamptz,
  last_result text check (last_result in ('ok','more','limited','permission','unknown','failed')),
  last_accepted integer not null default 0 check (last_accepted >= 0),
  retry_after timestamptz
);
insert into public.instagram_collab_control default values;
alter table public.instagram_collab_control enable row level security;
revoke all on public.instagram_collab_control from public, anon, authenticated, service_role;
grant select, update (enabled) on public.instagram_collab_control to authenticated;
grant select, update (last_tick_at, last_checked_at, last_result, last_accepted, retry_after)
  on public.instagram_collab_control to service_role;
create policy "Admins read collaboration settings" on public.instagram_collab_control
  for select to authenticated using ((select public.is_admin()));
create policy "Admins change collaboration switch" on public.instagram_collab_control
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create trigger log_instagram_collab_switch after update of enabled on public.instagram_collab_control
  for each row when (old.enabled is distinct from new.enabled) execute function public.log_admin_change();

-- Never keep the media, caption, owner name, token, or Graph response.
create table public.instagram_collab_attempts (
  id uuid primary key default gen_random_uuid(),
  media_id text not null check (media_id ~ '^[0-9]{1,32}$'),
  attempted_at timestamptz not null default now(),
  status text not null default 'sending' check (status in ('sending','accepted','limited','failed','unknown'))
);
alter table public.instagram_collab_attempts enable row level security;
revoke all on public.instagram_collab_attempts from public, anon, authenticated, service_role;
grant select on public.instagram_collab_attempts to authenticated;
grant select, insert, update (status) on public.instagram_collab_attempts to service_role;
create policy "Admins read collaboration attempts" on public.instagram_collab_attempts
  for select to authenticated using ((select public.is_admin()));
create index instagram_collab_time_idx on public.instagram_collab_attempts (attempted_at);
-- Retry only a request explicitly rejected by Meta for rate limiting.
create unique index instagram_collab_once_idx on public.instagram_collab_attempts (media_id)
  where status <> 'limited';

-- Serialize claims and check the switch immediately before every acceptance.
create function public.claim_instagram_collab(p_media_id text)
returns text language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.instagram_collab_control
    where id and enabled and (retry_after is null or retry_after <= now()) for update;
  if not found then return 'closed'; end if;
  if exists (select 1 from public.instagram_collab_attempts where media_id = p_media_id and status <> 'limited')
    then return 'duplicate'; end if;
  if (select count(*) from public.instagram_collab_attempts where attempted_at >= now() - interval '24 hours') >= 50
    then return 'limited'; end if;
  insert into public.instagram_collab_attempts (media_id) values (p_media_id);
  return 'claimed';
end;
$$;
revoke all on function public.claim_instagram_collab(text) from public, anon, authenticated;
grant execute on function public.claim_instagram_collab(text) to service_role;

-- Poll independently of the five DM slots. With the switch off the worker records a heartbeat only.
select cron.schedule(
  'instagram-collab-scheduler', '*/15 * * * *',
  $job$ select private.dispatch_instagram_job('collaboration'); $job$
);

select cron.schedule(
  'instagram-collab-cleanup', '35 * * * *',
  $job$
    update public.instagram_collab_attempts set status = 'unknown'
      where status = 'sending' and attempted_at < now() - interval '5 minutes';
    delete from public.instagram_collab_attempts where attempted_at < now() - interval '14 days';
    delete from cron.job_run_details
      where jobid in (select jobid from cron.job where jobname in ('instagram-collab-scheduler','instagram-collab-cleanup'))
        and end_time < now() - interval '14 days';
  $job$
);
