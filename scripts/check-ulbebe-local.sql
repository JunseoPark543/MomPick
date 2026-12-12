-- Run against an isolated local database. All test records and settings roll back.
begin;
set local plpgsql.check_asserts = on;

do $$
declare
  member_a uuid := gen_random_uuid();
  member_b uuid := gen_random_uuid();
  request_id uuid := gen_random_uuid();
  neighborhood text;
  created_post uuid;
  created_item uuid;
begin
  assert not has_function_privilege('anon', 'public.reserve_ulbebe_chat()', 'execute'), 'anonymous users can execute the quota function';
  assert has_function_privilege('authenticated', 'public.reserve_ulbebe_chat()', 'execute'), 'signed-in users cannot execute the quota function';
  assert not has_table_privilege('authenticated', 'private.ulbebe_chat_usage', 'select'), 'members can read private quota data';

  insert into auth.users(id, raw_user_meta_data) values
    (member_a, '{"adult_confirmed":true,"terms_agreed":true}'::jsonb),
    (member_b, '{"adult_confirmed":true,"terms_agreed":true}'::jsonb);
  select code into neighborhood from public.neighborhoods order by code limit 1;
  assert neighborhood is not null, 'missing local neighborhood seed';
  update public.profiles set neighborhood_code = neighborhood where id in (member_a, member_b);
  update public.app_settings set value = '2'::jsonb where key = 'ulbebe_chat_daily_limit';

  perform set_config('request.jwt.claim.sub', member_a::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', member_a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  assert public.reserve_ulbebe_chat(), 'first request should be allowed';
  assert public.reserve_ulbebe_chat(), 'second request should be allowed';
  assert not public.reserve_ulbebe_chat(), 'daily limit was not enforced';

  insert into public.posts(board, category, title, body, agent_request_id)
    values ('local', 'question', 'Test post', 'Test body', request_id)
    returning id into created_post;
  begin
    insert into public.posts(board, category, title, body, agent_request_id)
      values ('local', 'question', 'Duplicate post', 'Test body', request_id);
    raise exception 'duplicate post was accepted';
  exception when unique_violation then null;
  end;
  begin
    insert into public.posts(author_id, board, category, title, body, agent_request_id)
      values (member_b, 'local', 'question', 'Other author', 'Test body', gen_random_uuid());
    raise exception 'member could set author_id';
  exception when insufficient_privilege then null;
  end;

  insert into storage.objects(bucket_id, name)
    values ('used-images', member_a::text || '/test.jpg');
  assert exists (select 1 from storage.objects where bucket_id = 'used-images' and name = member_a::text || '/test.jpg'),
    'owner cannot find their own photo';
  insert into public.used_items(title, description, category, price, condition, image_paths, safe_pay_available, agent_request_id)
    values ('Test item', 'Test description', 'toy', 10000, 'good', array[member_a::text || '/test.jpg'], false, request_id)
    returning id into created_item;
  begin
    insert into public.used_items(title, description, category, price, condition, image_paths, safe_pay_available, agent_request_id)
      values ('Duplicate item', 'Test description', 'toy', 10000, 'good', array[member_a::text || '/test.jpg'], false, request_id);
    raise exception 'duplicate item was accepted';
  exception when unique_violation then null;
  end;
  reset role;

  assert exists (select 1 from public.posts where id = created_post and author_id = member_a and neighborhood_code = neighborhood), 'post author or neighborhood not assigned by server';
  assert exists (select 1 from public.used_items where id = created_item and seller_id = member_a and neighborhood_code = neighborhood), 'item seller or neighborhood not assigned by server';
  assert (select attempts from private.ulbebe_chat_usage where user_id = member_a) = 2, 'quota counter is incorrect';

  perform set_config('request.jwt.claim.sub', member_b::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', member_b, 'role', 'authenticated')::text, true);
  set local role authenticated;
  assert public.reserve_ulbebe_chat(), 'another member should have a separate quota';
  assert not exists (select 1 from storage.objects where bucket_id = 'used-images' and name = member_a::text || '/test.jpg'),
    'another member can list the photo';
  insert into public.posts(board, category, title, body, agent_request_id)
    values ('local', 'question', 'Another member post', 'Test body', request_id);
  begin
    insert into storage.objects(bucket_id, name) values ('used-images', member_a::text || '/other.jpg');
    raise exception 'member could upload to another member folder';
  exception when insufficient_privilege then null;
  end;
  reset role;

  update private.ulbebe_chat_usage
    set usage_day = (now() at time zone 'Asia/Seoul')::date - 1
    where user_id = member_a;
  perform set_config('request.jwt.claim.sub', member_a::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', member_a, 'role', 'authenticated')::text, true);
  set local role authenticated;
  assert public.reserve_ulbebe_chat(), 'a new day should reset the quota';
  reset role;
  assert (select attempts from private.ulbebe_chat_usage where user_id = member_a) = 1, 'quota did not reset';
  raise notice 'ulbebe local database checks passed';
end;
$$;
rollback;
