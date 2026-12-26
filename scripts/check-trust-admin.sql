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
rollback;
