-- 격리된 로컬 DB에서만 실행한다. 시험 계정과 변경은 모두 되돌린다.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  member_id uuid := gen_random_uuid();
  admin_id uuid := gen_random_uuid();
  changed integer;
begin
  assert not has_function_privilege('anon', 'public.reserve_ulbebe_chat_status()', 'execute'), 'anonymous users can reserve';
  assert has_function_privilege('authenticated', 'public.reserve_ulbebe_chat_status()', 'execute'), 'members cannot reserve';
  insert into auth.users(id, raw_user_meta_data) values
    (member_id, '{"adult_confirmed":true,"terms_agreed":true}'::jsonb),
    (admin_id, '{"adult_confirmed":true,"terms_agreed":true}'::jsonb);
  insert into public.admin_users(user_id) values (admin_id);
  update public.app_settings set value = 'false'::jsonb where key = 'ulbebe_chat_enabled';
  update public.app_settings set value = '2'::jsonb where key = 'ulbebe_chat_daily_limit';

  perform set_config('request.jwt.claim.sub', member_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', member_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  update public.app_settings set value = 'true'::jsonb where key = 'ulbebe_chat_enabled';
  get diagnostics changed = row_count;
  assert changed = 0, 'ordinary member could change the switch';
  assert public.reserve_ulbebe_chat_status() = 'unavailable', 'disabled switch did not block the request';
  assert not public.reserve_ulbebe_chat(), 'old quota function bypassed the switch';
  reset role;
  assert not exists (select 1 from private.ulbebe_chat_usage where user_id = member_id), 'disabled request consumed quota';

  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  update public.app_settings set value = 'true'::jsonb where key = 'ulbebe_chat_enabled';
  get diagnostics changed = row_count;
  assert changed = 1, 'admin could not enable the switch';
  begin
    update public.app_settings set value = '"yes"'::jsonb where key = 'ulbebe_chat_enabled';
    raise exception 'non-boolean value was accepted';
  exception when check_violation then null;
  end;
  reset role;

  perform set_config('request.jwt.claim.sub', member_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', member_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  assert public.reserve_ulbebe_chat_status() = 'ok', 'enabled switch did not allow the first request';
  assert public.reserve_ulbebe_chat_status() = 'ok', 'enabled switch did not allow the second request';
  assert public.reserve_ulbebe_chat_status() = 'daily_limit', 'daily limit did not work';
  reset role;
  assert (select attempts from private.ulbebe_chat_usage where user_id = member_id) = 2, 'quota counter incorrect';

  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  update public.app_settings set value = 'false'::jsonb where key = 'ulbebe_chat_enabled';
  reset role;
  perform set_config('request.jwt.claim.sub', member_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', member_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  set local role authenticated;
  assert public.reserve_ulbebe_chat_status() = 'unavailable', 'disabled switch did not block subsequent request';
  reset role;
  assert (select attempts from private.ulbebe_chat_usage where user_id = member_id) = 2, 'disabled request changed quota';
  raise notice 'ulbebe admin switch checks passed';
end;
$$;
rollback;
