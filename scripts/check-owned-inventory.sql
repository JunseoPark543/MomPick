-- 로컬 DB에서 실행한다. 가상 회원과 사진을 포함한 모든 변경을 마지막에 되돌린다.
begin;
set local plpgsql.check_asserts = on;

create function pg_temp.use_member(member uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', member::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', member, 'role', 'authenticated')::text, true);
end;
$$;
create function pg_temp.expect_error(statement text, expected_state text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlstate = expected_state then return; end if;
    raise;
  end;
  raise exception '거절되어야 하는 작업이 허용됐습니다 (%).', statement;
end;
$$;
create function pg_temp.add_listing(asset uuid default null) returns uuid language sql as $$
  insert into public.used_items(title, category, price, condition, image_paths, owned_item_id)
  values ('공개 이름', 'toy', 9800, 'used', array['shared/listing.jpg'], asset) returning id;
$$;

insert into auth.users (id,raw_user_meta_data) values
  ('10000000-aaaa-4000-8000-000000000001','{"adult_confirmed":true,"terms_agreed":true}'),
  ('10000000-aaaa-4000-8000-000000000002','{"adult_confirmed":true,"terms_agreed":true}');
insert into public.neighborhoods (code,sido,sigungu,dong) values ('TESTOWNED1','테스트','테스트','테스트');
update public.profiles set neighborhood_code = 'TESTOWNED1' where id in
  ('10000000-aaaa-4000-8000-000000000001','10000000-aaaa-4000-8000-000000000002');

set local role anon;
select pg_temp.expect_error('select * from public.owned_items', '42501');
select pg_temp.expect_error('select public.get_owned_summary()', '42501');
reset role;
set local role authenticated;
select pg_temp.use_member('10000000-aaaa-4000-8000-000000000001');
do $$
declare
  asset constant uuid := '20000000-aaaa-4000-8000-000000000001';
  other_owner constant uuid := '10000000-aaaa-4000-8000-000000000002';
  fields jsonb := '{"title":"내 장난감","category":"toy","brand":"비공개","model":"내 모델","purchase_price":50000,"usage_status":"unknown","notifications_enabled":true}';
  photo text := encode(decode('ffd8ff00ffd9','hex'),'base64');
  thumb text := encode(decode('ffd8ff01ffd9','hex'),'base64');
begin
  perform pg_temp.expect_error(format('select public.save_owned_item(%L,%L,true,%L,true,null,null)',asset,other_owner,fields),'P0001');
  assert public.save_owned_item(asset,auth.uid(),true,fields,true,photo,thumb) = asset;
  assert public.save_owned_item(asset,auth.uid(),true,fields || '{"title":"중복"}',false) = asset;
  assert (select title from public.owned_items where id=asset) = '내 장난감';
  assert public.get_owned_photo(asset)->>'base64' = photo;
  assert public.get_owned_photo(asset,true)->>'base64' = thumb;
  assert public.get_owned_summary() @> '{"ownedCount":1,"checkCount":1,"purchaseTotal":50000,"purchaseCount":1}'::jsonb;
  perform pg_temp.expect_error(format('select public.save_owned_item(%L,%L,false,%L,true,%L)',asset,auth.uid(),fields || '{"title":"실패"}','QQ=='),'23514');
  assert (select title from public.owned_items where id=asset) = '내 장난감';
  perform public.review_owned_item(asset, 'later');
  assert (select count(*) from public.list_owned_items(0,5,'check')) = 0;
  assert (public.get_owned_summary()->>'checkCount')::int = 0;
  perform public.review_owned_item(asset, 'not_in_use');
  assert (select count(*) from public.list_owned_items(0,1,'not_in_use')) = 1;
  assert (select snoozed_until is null and checked_at is not null from public.owned_items where id=asset);
  perform pg_temp.expect_error('select * from private.owned_item_photos','42501');
  perform pg_temp.expect_error(format('update public.owned_items set owner_id=%L where id=%L',other_owner,asset),'42501');

  perform set_config('test.owned_listing', pg_temp.add_listing(asset)::text, true);
  assert (select listing_status from public.owned_items where id=asset) = 'selling';
  perform pg_temp.expect_error(format('select pg_temp.add_listing(%L)',asset),'23505');
  perform pg_temp.expect_error(format('select public.delete_owned_item(%L)',asset),'P0001');
  update public.used_items set status='reserved' where owned_item_id=asset;
  assert (select listing_status from public.owned_items where id=asset) = 'reserved';
  delete from public.used_items where owned_item_id = asset;
  assert (select listing_id is null and listing_status is null from public.owned_items where id=asset);
end;
$$;

select pg_temp.use_member('10000000-aaaa-4000-8000-000000000002');
do $$
declare asset constant uuid := '20000000-aaaa-4000-8000-000000000001';
begin
  assert (select count(*) from public.owned_items where id=asset) = 0;
  assert public.get_owned_photo(asset) is null;
  assert (select count(*) from public.list_owned_items(0,20,'all')) = 0;
  perform pg_temp.expect_error(format('select pg_temp.add_listing(%L)',asset),'P0001');
  perform pg_temp.expect_error(format('select public.delete_owned_item(%L)',asset),'P0001');
  perform pg_temp.expect_error(format('select public.review_owned_item(%L,%L)',asset,'in_use'),'P0001');
end;
$$;

select pg_temp.use_member('10000000-aaaa-4000-8000-000000000001');
select set_config('test.owned_listing',pg_temp.add_listing('20000000-aaaa-4000-8000-000000000001')::text,true);
select set_config('test.legacy_listing',pg_temp.add_listing()::text,true);
select pg_temp.expect_error(format('select public.import_owned_purchase(%L)',current_setting('test.owned_listing')),'P0001');
reset role;
-- 기존 거래완료 함수가 기록하는 값. 가격 확인 기록은 없는 기존 직거래로 검증한다.
update public.used_items set status='sold',sold_at=now(),buyer_id='10000000-aaaa-4000-8000-000000000002'
where id=current_setting('test.owned_listing')::uuid;
set local role authenticated;
select pg_temp.use_member('10000000-aaaa-4000-8000-000000000002');
do $$
declare
  source uuid := current_setting('test.owned_listing')::uuid;
  asset uuid := public.import_owned_purchase(source);
  fields jsonb := '{"title":"산 장난감","category":"toy","usage_status":"in_use","notifications_enabled":false}';
begin
  assert asset = public.import_owned_purchase(source);
  assert (select count(*) from public.owned_items) = 1;
  assert (select brand is null and model is null and purchase_price is null and purchased_on is not null
    and source_purchase_id = source and title='공개 이름' from public.owned_items where id=asset);
  assert public.get_owned_photo(asset)->>'path' = 'shared/listing.jpg';
  perform public.save_owned_item(asset,auth.uid(),false,fields,false);
  assert public.get_owned_photo(asset) is not null;
  perform public.save_owned_item(asset,auth.uid(),false,fields,true);
  assert public.get_owned_photo(asset) is null;
  perform public.delete_owned_item(asset);
  assert (select count(*) from public.owned_items) = 0;
  perform pg_temp.expect_error(format('select public.import_owned_purchase(%L)',current_setting('test.legacy_listing')),'P0001');
end;
$$;

select pg_temp.use_member('10000000-aaaa-4000-8000-000000000001');
do $$
declare asset constant uuid := '20000000-aaaa-4000-8000-000000000001';
begin
  assert (select count(*) from public.list_owned_items(0,10,'sold')) = 1;
  assert (public.get_owned_summary()->>'ownedCount')::int = 0;
  delete from public.used_items where id=current_setting('test.owned_listing')::uuid;
  assert (select listing_id is null and listing_status='sold' from public.owned_items where id=asset);
  perform pg_temp.expect_error(format('select pg_temp.add_listing(%L)',asset),'P0001');
  perform public.delete_owned_item(asset);
  assert (select count(*) from public.owned_items) = 0;
end;
$$;
reset role;
do $$
begin
  assert not exists (select from private.owned_item_photos where item_id='20000000-aaaa-4000-8000-000000000001');
end;
$$;
rollback;
