-- Run only in a disposable database with no production job destination.
begin;
do $$
begin
  if exists (select 1 from public.instagram_dm_scheduler_secret where project_ref is not null)
     or exists (select 1 from public.instagram_alert_settings where telegram_enabled or web_enabled)
     or exists (select 1 from public.instagram_push_subscriptions)
     or exists (select 1 from public.instagram_alerts) then
    raise exception 'Use a fresh, unbound test database';
  end if;
  if has_table_privilege('anon','public.instagram_alerts','select')
     or has_table_privilege('anon','public.instagram_push_subscriptions','select')
     or has_table_privilege('authenticated','public.instagram_alerts','insert')
     or has_column_privilege('authenticated','public.instagram_alert_settings','telegram_ready','update')
     or has_column_privilege('service_role','public.instagram_alert_settings','telegram_enabled','update')
     or has_column_privilege('authenticated','public.instagram_push_subscriptions','user_id','insert') then
    raise exception 'Unexpected grant';
  end if;
end $$;

insert into auth.users(id,raw_user_meta_data) values
  ('29000000-0000-4000-8000-000000000001','{"adult_confirmed":true,"terms_agreed":true}'),
  ('29000000-0000-4000-8000-000000000002','{"adult_confirmed":true,"terms_agreed":true}');
insert into public.admin_users(user_id) values
  ('29000000-0000-4000-8000-000000000001'), ('29000000-0000-4000-8000-000000000002');

set local role service_role;
update public.instagram_alert_settings set telegram_ready = true, vapid_public_key = 'B' || repeat('a',86), checked_at = now();
insert into public.instagram_alerts(id, kind, web_status, telegram_status) values
  (repeat('a',64),'received','pending','off'),(repeat('a',64),'received','pending','off') on conflict(id) do nothing;
update public.instagram_alerts set web_status = 'inbox' where id = repeat('a',64);

set local role authenticated;
-- 관리자 업무는 2단계 로그인(aal2) 세션만 할 수 있다 (20261222050300).
set local request.jwt.claims = '{"aal":"aal2"}';
set local request.jwt.claim.sub = '29000000-0000-4000-8000-000000000003';
do $$ begin
  update public.instagram_alert_settings set telegram_enabled = true where id;
  if found or exists(select 1 from public.instagram_alert_settings)
     or exists(select 1 from public.instagram_alerts) then raise exception 'Non-admin alert access'; end if;
  begin
    insert into public.instagram_push_subscriptions(endpoint,p256dh,auth_key)
      values ('https://fcm.googleapis.com/fcm/send/denied','B' || repeat('x',86),repeat('y',22));
    raise exception 'Non-admin registered';
  exception when insufficient_privilege then null; end;
end $$;

set local request.jwt.claim.sub = '29000000-0000-4000-8000-000000000001';
update public.instagram_alert_settings set web_enabled = true, kinds = array['received','sent'] where id;
insert into public.instagram_push_subscriptions(endpoint,p256dh,auth_key)
  values ('https://fcm.googleapis.com/fcm/send/test','B' || repeat('x',86),repeat('y',22));
do $$ begin
  if not exists(select 1 from public.instagram_alert_settings where web_enabled and not telegram_enabled and telegram_ready)
    or (select count(*) from public.instagram_alerts) <> 1
    or (select count(*) from public.instagram_push_subscriptions) <> 1 then raise exception 'Admin access failed'; end if;
  begin
    update public.instagram_alert_settings set kinds = array['wrong'] where id;
    raise exception 'Invalid event accepted';
  exception when check_violation then null; end;
end $$;
set local request.jwt.claim.sub = '29000000-0000-4000-8000-000000000002';
do $$ begin
  delete from public.instagram_push_subscriptions;
  if found or exists(select 1 from public.instagram_push_subscriptions) then raise exception 'Cross-admin device access'; end if;
end $$;
reset role;
delete from public.admin_users where user_id = '29000000-0000-4000-8000-000000000001';
do $$ begin
  if exists(select 1 from public.instagram_push_subscriptions) then raise exception 'Orphan subscription'; end if;
end $$;
rollback;
