-- 운영과 분리된 시험 DB 전용. 실제 사용자, 연락처, 메일을 사용하지 않는다.
begin;
do $$
begin
  begin
    insert into auth.users(id,raw_user_meta_data) values ('f6b7fd14-654b-429a-843c-3b0343930005','{"terms_agreed":true}');
    assert false, '성인 확인 생략';
  exception when raise_exception then assert sqlerrm like '만 19세%'; end;
  begin
    insert into auth.users(id,raw_user_meta_data) values ('f6b7fd14-654b-429a-843c-3b0343930005','{"adult_confirmed":true}');
    assert false, '약관 동의 생략';
  exception when raise_exception then assert sqlerrm like '만 19세%'; end;
end;
$$;
insert into auth.users(id,raw_user_meta_data)
select ('f6b7fd14-654b-429a-843c-3b034393000'||n)::uuid, '{"adult_confirmed":true,"terms_agreed":true}'::jsonb
from generate_series(1,4) n;
insert into public.admin_users(user_id) values ('f6b7fd14-654b-429a-843c-3b0343930003');
update public.profiles set neighborhood_code=(select min(code) from public.neighborhoods),
  nickname='점검용'||right(id::text,1) where id::text like 'f6b7fd14-654b-429a-843c-3b034393000%';
set local role authenticated;
set local request.jwt.claim.sub='f6b7fd14-654b-429a-843c-3b0343930001';
set local request.jwt.claims='{"aal":"aal2"}';
do $$
begin
  assert not public.is_admin();
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930003',true);
  perform set_config('request.jwt.claims','{"aal":"aal1"}',true);
  assert not public.is_admin();
  assert (select count(*)=1 from public.admin_users);
  assert not exists (select from public.admin_actions);
  perform set_config('request.jwt.claims','{"aal":"aal2"}',true);
  assert public.is_admin();
end;
$$;
rollback;
