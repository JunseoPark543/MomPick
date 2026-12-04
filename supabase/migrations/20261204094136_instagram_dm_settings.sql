-- One set of reply instructions for the MomPick Instagram account.
create table public.instagram_dm_settings (
  id boolean primary key default true check (id),
  tone text not null default '' check (char_length(tone) <= 8000),
  guidance text not null default '' check (char_length(guidance) <= 8000),
  check (char_length(trim(tone)) > 0 or char_length(trim(guidance)) > 0)
);

alter table public.instagram_dm_settings enable row level security;
revoke all on public.instagram_dm_settings from public, anon, authenticated;
grant select, insert, update on public.instagram_dm_settings to authenticated;
grant select on public.instagram_dm_settings to service_role;
create policy "Admins can read Instagram DM settings" on public.instagram_dm_settings
  for select to authenticated using ((select public.is_admin()));
create policy "Admins can create Instagram DM settings" on public.instagram_dm_settings
  for insert to authenticated with check ((select public.is_admin()));
create policy "Admins can update Instagram DM settings" on public.instagram_dm_settings
  for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create trigger log_instagram_dm_settings_change
  after insert or update on public.instagram_dm_settings
  for each row execute function public.log_admin_change();
