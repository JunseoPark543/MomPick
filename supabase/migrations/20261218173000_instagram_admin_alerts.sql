-- Alerts do not grant any permission to accept an invitation or reply on Instagram.
create table public.instagram_alert_settings (
  id boolean primary key default true check (id),
  web_enabled boolean not null default false,
  telegram_enabled boolean not null default false,
  telegram_preview boolean not null default false,
  kinds text[] not null default array['invite','accepted','sent','received','heart','error'],
  telegram_ready boolean not null default false,
  vapid_public_key text check (vapid_public_key ~ '^B[A-Za-z0-9_-]{86}$'),
  checked_at timestamptz,
  check (array_ndims(kinds) = 1 and cardinality(kinds) between 1 and 6 and
    kinds <@ array['invite','accepted','sent','received','heart','error'])
);
insert into public.instagram_alert_settings default values;
alter table public.instagram_alert_settings enable row level security;
revoke all on public.instagram_alert_settings from public, anon, authenticated, service_role;
grant select, update (web_enabled, telegram_enabled, telegram_preview, kinds)
  on public.instagram_alert_settings to authenticated;
grant select, update (telegram_ready, vapid_public_key, checked_at)
  on public.instagram_alert_settings to service_role;
create policy "Admins read alert preferences" on public.instagram_alert_settings
  for select to authenticated using ((select public.is_admin()));
create policy "Admins change alert preferences" on public.instagram_alert_settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create trigger log_instagram_alert_settings after update of web_enabled, telegram_enabled, telegram_preview, kinds
  on public.instagram_alert_settings for each row execute function public.log_admin_change();

-- An admin can manage only their own devices. Removing the admin also removes all their devices.
create table public.instagram_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text unique not null check (length(endpoint) between 15 and 2048 and endpoint like 'https://%'),
  user_id uuid not null default auth.uid() references public.admin_users(user_id) on delete cascade,
  p256dh text not null check (p256dh ~ '^B[A-Za-z0-9_-]{86}$'),
  auth_key text not null check (auth_key ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now()
);
create index instagram_push_owner_idx on public.instagram_push_subscriptions(user_id);
alter table public.instagram_push_subscriptions enable row level security;
revoke all on public.instagram_push_subscriptions from public, anon, authenticated, service_role;
grant select, delete, insert (endpoint, p256dh, auth_key) on public.instagram_push_subscriptions to authenticated;
grant select, delete on public.instagram_push_subscriptions to service_role;
create policy "Admins read own devices" on public.instagram_push_subscriptions
  for select to authenticated using ((select public.is_admin()) and user_id = (select auth.uid()));
create policy "Admins register own devices" on public.instagram_push_subscriptions
  for insert to authenticated with check ((select public.is_admin()) and user_id = (select auth.uid()));
create policy "Admins unregister own devices" on public.instagram_push_subscriptions
  for delete to authenticated using ((select public.is_admin()) and user_id = (select auth.uid()));

-- One-way event fingerprint only. No username, caption, message, Telegram credentials or push keys here.
create table public.instagram_alerts (
  id text primary key check (id ~ '^[a-f0-9]{64}$'),
  kind text not null check (kind in ('invite','accepted','sent','received','heart','error')),
  created_at timestamptz not null default now(),
  web_status text not null check (web_status in ('off','pending','inbox','sent','partial','failed')),
  telegram_status text not null check (telegram_status in ('off','pending','sent','failed'))
);
create index instagram_alerts_time_idx on public.instagram_alerts(created_at desc);
alter table public.instagram_alerts enable row level security;
revoke all on public.instagram_alerts from public, anon, authenticated, service_role;
grant select on public.instagram_alerts to authenticated;
grant select, insert, update (web_status, telegram_status) on public.instagram_alerts to service_role;
create policy "Admins read Instagram alerts" on public.instagram_alerts
  for select to authenticated using ((select public.is_admin()));

select cron.schedule('instagram-alert-cleanup', '40 * * * *', $job$
  delete from public.instagram_alerts where created_at < now() - interval '14 days';
  delete from cron.job_run_details where jobid in
    (select jobid from cron.job where jobname = 'instagram-alert-cleanup')
    and end_time < now() - interval '14 days';
$job$);
