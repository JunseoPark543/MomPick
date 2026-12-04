create table public.instagram_dm_control (
  id boolean primary key default true check (id),
  enabled boolean not null default false
);

insert into public.instagram_dm_control (id, enabled) values (true, false);
alter table public.instagram_dm_control enable row level security;
revoke all on public.instagram_dm_control from public, anon, authenticated;
grant select, update on public.instagram_dm_control to authenticated;
grant select on public.instagram_dm_control to service_role;
create policy "Admins can read Instagram DM control" on public.instagram_dm_control
  for select to authenticated using ((select public.is_admin()));
create policy "Admins can update Instagram DM control" on public.instagram_dm_control
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create trigger log_instagram_dm_control_change
  after update on public.instagram_dm_control
  for each row execute function public.log_admin_change();

alter table public.instagram_dm_events drop constraint instagram_dm_events_status_check;
alter table public.instagram_dm_events add constraint instagram_dm_events_status_check
  check (status in ('processing', 'sending', 'sent', 'failed', 'unknown', 'cancelled'));
