-- 운영과 분리된 시험 DB 전용. 키즈카페 입점 신청 → 입점 확정 → 서류 → 업체 확인 → 공개 흐름과 권한을 확인한다.
-- 가상 회원만 만들고 마지막에 되돌린다 (rollback).
begin;
insert into auth.users(id, raw_user_meta_data)
select ('0c1d2e3f-0000-4000-8000-00000000000' || n)::uuid, '{"adult_confirmed":true,"terms_agreed":true}'::jsonb
from generate_series(1, 4) n;
-- 1 신청 업체 / 2 다른 회원 / 3 관리자 / 4 반려 후 재신청 업체
insert into public.admin_users(user_id) values ('0c1d2e3f-0000-4000-8000-000000000003');

create temp table t (key text primary key, id uuid);
grant all on t to authenticated, anon;

set local role authenticated;
set local request.jwt.claims = '{"aal":"aal2"}';
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000001';

do $$
declare
  cafe uuid;
  n int;
begin
  cafe := public.start_kids_cafe('예시 키즈카페', '시험점', '김담당', '010-1234-5678', 'Manager@Example.com');
  insert into t values ('cafe', cafe);

  begin
    perform public.start_kids_cafe('두번째', '', '김담당', '010-1234-5678', 'm@example.com');
    assert false, '계정당 두 번째 신청서가 만들어짐';
  exception when raise_exception then assert sqlerrm like '이미 작성한%'; end;

  assert (select count(*) = 1 from public.kids_cafes where id = cafe and status = 'draft'), '자기 신청서를 못 봄';
  assert (select count(*) = 0 from public.kids_cafe_private), '업체가 비공개 표를 직접 봄';
  assert (select manager_email = 'manager@example.com' from public.get_kids_cafe_contact(cafe)), '연락처 함수가 안 됨';
  assert (select s.kind = 'kids_cafe' and s.status = 'pending' from public.sellers s
          join public.kids_cafes c on c.seller_id = s.id where c.id = cafe), '키즈카페 업체가 심사 중으로 안 만들어짐';

  -- 업체가 바꾸면 안 되는 칸
  begin
    update public.kids_cafes set status = 'published' where id = cafe;
    assert false, '업체가 공개 상태를 바꿈';
  exception when raise_exception then assert sqlerrm like '공개 상태와%'; end;
  begin
    update public.kids_cafes set inspection_status = 'not_applicable' where id = cafe;
    assert false, '업체가 안전검사 상태를 바꿈';
  exception when raise_exception then null; end;
  begin
    update public.kids_cafes set photos = array['00000000-0000-0000-0000-000000000000/x.jpg'] where id = cafe;
    assert false, '다른 폴더 사진을 연결함';
  exception when raise_exception then null; end;
  begin
    update public.kids_cafes set booking_url = 'javascript:alert(1)' where id = cafe;
    assert false, '예약 링크에 http(s)가 아닌 주소가 들어감';
  exception when check_violation then null; end;

  -- 빠진 항목이 있으면 제출되지 않는다
  begin
    perform public.submit_kids_cafe(cafe, true, true, true);
    assert false, '빈 신청서가 제출됨';
  exception when raise_exception then assert sqlerrm like '%항목을 채워 주세요'; end;

  update public.kids_cafes set
    summary = '영아 공간이 넓은 예시 키즈카페',
    neighborhood_code = (select min(code) from public.neighborhoods),
    address = '서울 예시구 예시로 1',
    phone = '02-000-0000',
    photos = array[cafe || '/a.jpg', cafe || '/b.jpg', cafe || '/c.jpg'],
    min_months = 0, max_months = 84,
    prices = '{"child": 15000, "guardian": 5000}',
    base_minutes = 120,
    opening_hours = '{"mon": null, "tue": {"open": "10:00", "close": "20:00"}}',
    guardian_rule = '보호자 1명 동반',
    parking_type = 'free',
    refund_info = '이용 전 전액 환불',
    owner_name = '홍대표',
    business_number = '123-45-67890'
  where id = cafe;

  begin
    perform public.submit_kids_cafe(cafe, true, false, true);
    assert false, '동의 없이 제출됨';
  exception when raise_exception then null; end;
  perform public.submit_kids_cafe(cafe, true, true, true);
  assert (select status = 'submitted' and submitted_at is not null from public.kids_cafes where id = cafe);
  assert (select consent_at is not null from public.get_kids_cafe_contact(cafe));

  -- 입점 확정 전에는 서류·확인 불가
  begin
    insert into public.kids_cafe_documents(cafe_id, kind, path) values (cafe, 'insurance_policy', cafe || '/doc.pdf');
    assert false, '입점 확정 전 서류가 올라감';
  exception when insufficient_privilege then null; end;
  begin
    perform public.confirm_kids_cafe(cafe);
    assert false, '입점 확정 전 확인됨';
  exception when raise_exception then null; end;
  assert not public.kids_cafe_document_allowed(cafe || '/doc.pdf', 'add'), '입점 확정 전 서류 저장소 업로드 허용';
  assert public.kids_cafe_photo_allowed(cafe || '/d.jpg', 'add'), '검토 중 사진 업로드가 막힘';

  -- 키즈카페 업체는 상품을 올리지 못한다
  begin
    insert into public.products(seller_id, name, category, price)
    values ((select seller_id from public.kids_cafes where id = cafe), '시험 상품', 'babyfood', 1000);
    assert false, '키즈카페 업체가 상품을 올림';
  exception when insufficient_privilege then null; end;
end;
$$;

-- 다른 회원과 비회원에게는 공개 전 신청서가 안 보인다
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000002';
do $$
declare cafe uuid := (select id from t where key = 'cafe');
begin
  assert (select count(*) = 0 from public.kids_cafes where id = cafe), '다른 회원이 작성 중 신청서를 봄';
  begin
    perform public.get_kids_cafe_contact(cafe);
    assert false, '다른 회원이 연락처를 봄';
  exception when raise_exception then null; end;
  assert not public.kids_cafe_photo_allowed(cafe || '/a.jpg', 'view'), '다른 회원이 공개 전 사진을 봄';
  update public.kids_cafes set summary = '다른 사람 수정' where id = cafe;
  assert not found, '다른 회원이 신청서를 고침';
end;
$$;

-- 관리자: 입점 확정 (업체 활동)
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000003';
do $$
declare cafe uuid := (select id from t where key = 'cafe');
begin
  update public.sellers set status = 'active' where id = (select seller_id from public.kids_cafes where id = cafe);
  update public.kids_cafe_private set admin_note = '운영 메모', review_message = '보험증권을 올려 주세요', promotion_terms = '서로 홍보'
  where cafe_id = cafe;
  begin
    update public.kids_cafes set status = 'published' where id = cafe;
    assert false, '업체 확인 전에 공개됨';
  exception when raise_exception then assert sqlerrm like '업체가 완성된%'; end;
end;
$$;

-- 업체: 서류 제출, 확인 후 수정하면 확인이 풀린다
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000001';
do $$
declare cafe uuid := (select id from t where key = 'cafe');
begin
  insert into public.kids_cafe_documents(cafe_id, kind, path, file_name, expires_on)
  values (cafe, 'insurance_policy', cafe || '/doc.pdf', '보험증권.pdf', current_date + 300);
  begin
    insert into public.kids_cafe_documents(cafe_id, kind, path) values (cafe, 'other', '00000000-0000-0000-0000-000000000000/x.pdf');
    assert false, '다른 폴더 경로로 서류가 등록됨';
  exception when check_violation then null; end;
  assert public.kids_cafe_document_allowed(cafe || '/doc2.pdf', 'add');
  assert (select review_message = '보험증권을 올려 주세요' from public.get_kids_cafe_contact(cafe));
  perform public.confirm_kids_cafe(cafe);
  assert (select owner_confirmed_at is not null from public.kids_cafes where id = cafe);
  update public.kids_cafes set description = '내용 수정' where id = cafe;
  assert (select owner_confirmed_at is null from public.kids_cafes where id = cafe), '수정 후에도 확인이 남음';
  perform public.confirm_kids_cafe(cafe);
  perform public.save_kids_cafe_contact(cafe, '박담당', '010-9999-0000', 'new@example.com', '010-1111-2222');
  assert (select contact_email = 'new@example.com' from public.seller_contacts
          where seller_id = (select seller_id from public.kids_cafes where id = cafe)), '업체 연락처가 같이 안 바뀜';
end;
$$;

-- 다른 회원은 서류를 못 본다
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000002';
do $$
declare cafe uuid := (select id from t where key = 'cafe');
begin
  assert (select count(*) = 0 from public.kids_cafe_documents), '다른 회원이 서류 목록을 봄';
  assert not public.kids_cafe_document_allowed(cafe || '/doc.pdf', 'view'), '다른 회원이 서류 파일을 봄';
end;
$$;

-- 관리자: 안전검사·보험 확인 후 공개
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000003';
do $$
declare cafe uuid := (select id from t where key = 'cafe');
begin
  begin
    update public.kids_cafes set status = 'published', verified_at = current_date where id = cafe;
    assert false, '보험 확인 없이 공개됨';
  exception when raise_exception then null; end;
  update public.kids_cafe_documents set checked_at = now() where cafe_id = cafe;
  update public.kids_cafes set
    inspection_status = 'not_applicable',
    insurance_status = 'verified', insurance_expires_at = current_date + 300,
    verified_at = current_date, status = 'published'
  where id = cafe;
  assert (select published_at is not null from public.kids_cafes where id = cafe);
  assert exists (select from public.admin_actions where target_table = 'kids_cafes' and target_id = cafe::text), '관리자 작업 기록 없음';
end;
$$;

-- 공개 후: 다른 회원·비회원이 보고, 업체는 더 못 고치며, 확인된 서류는 못 지운다
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000002';
do $$
declare cafe uuid := (select id from t where key = 'cafe');
begin
  assert (select count(*) = 1 from public.kids_cafes where id = cafe), '공개 후 다른 회원에게 안 보임';
  assert public.kids_cafe_photo_allowed(cafe || '/a.jpg', 'view'), '공개된 사진이 안 보임';
  assert not public.kids_cafe_photo_allowed(cafe || '/d.jpg', 'view'), '페이지에 없는 사진이 공개됨';
end;
$$;
reset role;
set local role anon;
do $$
declare cafe uuid := (select id from t where key = 'cafe');
begin
  assert (select count(*) = 1 from public.kids_cafes where id = cafe), '공개 후 비회원에게 안 보임';
  assert public.kids_cafe_photo_allowed(cafe || '/a.jpg', 'view');
end;
$$;
reset role;
set local role authenticated;
set local request.jwt.claims = '{"aal":"aal2"}';
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000001';
do $$
declare cafe uuid := (select id from t where key = 'cafe');
begin
  update public.kids_cafes set summary = '공개 후 몰래 수정' where id = cafe;
  assert not found, '공개 후 업체가 직접 고침';
  assert not public.kids_cafe_photo_allowed(cafe || '/e.jpg', 'add'), '공개 후 사진 업로드 허용';
  delete from public.kids_cafe_documents where cafe_id = cafe;
  assert not found, '확인된 서류를 업체가 지움';
end;
$$;

-- 보험이 만료되면 상태를 바꾸지 않아도 부모 화면에서 빠진다
reset role;
update public.kids_cafes set insurance_expires_at = current_date - 1 where id = (select id from t where key = 'cafe');
set local role anon;
do $$
begin
  assert (select count(*) = 0 from public.kids_cafes where id = (select id from t where key = 'cafe')), '보험 만료 후에도 보임';
end;
$$;

-- 반려 → 보완 → 다시 제출
reset role;
set local role authenticated;
set local request.jwt.claims = '{"aal":"aal2"}';
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000004';
do $$
declare cafe uuid;
begin
  cafe := public.start_kids_cafe('반려 카페', '', '이담당', '010-2222-3333', 'r@example.com');
  insert into t values ('rejected', cafe);
  update public.kids_cafes set
    summary = '소개', neighborhood_code = (select min(code) from public.neighborhoods), address = '주소', phone = '02-111-1111',
    photos = array[cafe || '/a.jpg', cafe || '/b.jpg', cafe || '/c.jpg'], min_months = 12, max_months = 96,
    prices = '{"child": 12000}', base_minutes = 90, opening_hours = '{"sat": {"open": "10:00", "close": "19:00"}}',
    guardian_rule = '보호자 동반', parking_type = 'none', refund_url = 'https://example.com/refund',
    owner_name = '이대표', business_number = '111-22-33333'
  where id = cafe;
  perform public.submit_kids_cafe(cafe, true, true, true);
  begin
    perform public.submit_kids_cafe(cafe, true, true, true);
    assert false, '심사 중 다시 제출됨';
  exception when raise_exception then null; end;
end;
$$;
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000003';
update public.sellers set status = 'rejected' where id = (select seller_id from public.kids_cafes where id = (select id from t where key = 'rejected'));
set local request.jwt.claim.sub = '0c1d2e3f-0000-4000-8000-000000000004';
do $$
declare cafe uuid := (select id from t where key = 'rejected');
begin
  update public.kids_cafes set summary = '보완한 소개' where id = cafe;
  assert found, '반려 후 보완 수정이 막힘';
  perform public.submit_kids_cafe(cafe, true, true, true);
  assert (select s.status = 'pending' from public.sellers s join public.kids_cafes c on c.seller_id = s.id where c.id = cafe),
    '다시 제출 후 심사 중으로 안 바뀜';
end;
$$;

reset role;
select 'kids cafe checks passed' as result;
rollback;
