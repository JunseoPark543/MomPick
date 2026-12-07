-- 로컬 DB용. 실제 채팅·거래 완료·양측 금액 확인 절차를 거친 뒤 전체를 롤백한다.
begin;
set local plpgsql.check_asserts = on;
create function pg_temp.member(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub',uid,'role','authenticated')::text,true);
end;
$$;
create function pg_temp.denied(cmd text, expected_state text) returns void language plpgsql as $$
begin
  begin
    execute cmd;
  exception when others then
    if sqlstate = expected_state then return; end if;
    raise;
  end;
  raise exception '거절되어야 하는 작업이 허용됐습니다 (%).', cmd;
end;
$$;
do $$
declare
  seller uuid := gen_random_uuid(); buyer uuid := gen_random_uuid(); observer uuid := gen_random_uuid();
  asset uuid := gen_random_uuid(); comparison uuid := gen_random_uuid();
  item uuid; room uuid; listings uuid[] := '{}'; i int; imported uuid; edited uuid; cleared uuid;
  model_name text := '가격-' || gen_random_uuid()::text;
  fields jsonb := jsonb_build_object('title','실거래 검증','brand','테스트','model',model_name,'category','toy',
     'usage_status','in_use','notifications_enabled',false,'purchase_price',99000);
  test_day date := (now() at time zone 'Asia/Seoul')::date;
  baseline jsonb; actual jsonb; report jsonb; prior_elapsed bigint;
begin
  select coalesce(jsonb_object_agg(kind,total),'{}') into baseline from private.used_feature_daily where day=test_day;
  select coalesce(sum(elapsed_seconds),0) into prior_elapsed from private.used_feature_daily
    where day=test_day and kind='owned_registration_timed';
  insert into auth.users(id,raw_user_meta_data) select u,'{"adult_confirmed":true,"terms_agreed":true}'::jsonb
    from unnest(array[seller,buyer,observer]) u;
  update public.profiles set neighborhood_code=(select code from public.neighborhoods limit 1)
    where id in (seller,buyer,observer);
  set local role anon;
  perform pg_temp.denied('select public.record_used_event(''listing_draft_created'')','42501');
  perform pg_temp.denied('select public.record_used_registration_time(''owned_registration_timed'',30)','42501');
  perform pg_temp.denied('select * from public.get_my_used_trade_prices(array[]::uuid[])','42501');
  reset role;
  set local role authenticated;
  perform pg_temp.member(seller);
  perform public.save_owned_item(asset,seller,true,fields,false);
  perform public.record_used_event('listing_draft_created');
  perform public.record_used_registration_time('owned_registration_timed',30);
  perform public.record_used_registration_time('owned_registration_timed',50);
  perform pg_temp.denied('select public.record_used_registration_time(''owned_registration_timed'',-1)','P0001');
  assert public.reserve_used_photo_analysis();
  perform pg_temp.denied('select public.record_used_event(''trade_completed'')','P0001');
  perform pg_temp.denied('select public.record_used_analysis_metric(true,''test'',100)','42501');
  for i in 1..6 loop
    insert into public.used_items(title,category,listing_brand,listing_model,price,condition,image_paths,owned_item_id)
    values ('판매글','toy','테스트',model_name,9000+i,'used',array['shared.jpg'],case when i=1 then asset end)
    returning id into item;
    listings := array_append(listings,item);
  end loop;
  perform pg_temp.denied(format('select public.propose_used_trade_price(%L,100)',listings[1]),'P0001');
  perform pg_temp.member(buyer);
  perform public.save_owned_item(comparison,buyer,true,fields,false);
  for i in 1..6 loop
    perform pg_temp.member(buyer);
    insert into public.chat_rooms(item_id) values (listings[i]) returning id into room;
    perform pg_temp.member(seller);
    assert public.complete_used_trade(room,'direct') = 0;
    perform public.propose_used_trade_price(listings[i], i*100);
  end loop;
  perform pg_temp.denied(format('select public.confirm_used_trade_price(%L,100)',listings[1]),'P0001');
  perform pg_temp.member(observer);
  perform pg_temp.denied(format('select public.propose_used_trade_price(%L,100)',listings[1]),'P0001');
  perform pg_temp.denied(format('select public.confirm_used_trade_price(%L,100)',listings[1]),'P0001');
  assert (select count(*) from public.get_my_used_trade_prices(listings))=0;
  perform pg_temp.denied('select * from private.used_trade_prices','42501');
  perform pg_temp.denied('select * from private.used_feature_daily','42501');
  perform pg_temp.member(buyer);
  assert (select count(*) from public.get_my_used_trade_prices(listings) where confirmed_at is null)=6;
  perform pg_temp.denied(format('select public.propose_used_trade_price(%L,100)',listings[1]),'P0001');
  perform pg_temp.denied(format('select public.confirm_used_trade_price(%L,101)',listings[1]),'P0001');
  edited := public.import_owned_purchase(listings[2]);
  cleared := public.import_owned_purchase(listings[3]);
  perform public.save_owned_item(edited,buyer,false,fields || '{"purchase_price":333}',false);
  perform public.save_owned_item(cleared,buyer,false,fields || '{"purchase_price":444}',false);
  perform public.save_owned_item(cleared,buyer,false,fields || '{"purchase_price":null}',false);
  for i in 1..4 loop perform public.confirm_used_trade_price(listings[i],i*100); end loop;
  assert (select purchase_price=333 from public.owned_items where id=edited);
  assert (select purchase_price is null from public.owned_items where id=cleared);
  assert public.get_owned_price_insight(comparison)#>'{prices,closed}' is null;
  perform public.confirm_used_trade_price(listings[5],500);
  perform public.confirm_used_trade_price(listings[5],500);
  report := public.get_owned_price_insight(comparison);
  assert report#>'{prices,closed}'='{"count":5,"low":100,"high":500,"median":300}'::jsonb;
  assert report#>'{prices,asking}' is null;
  imported := public.import_owned_purchase(listings[1]);
  assert public.import_owned_purchase(listings[1])=imported;
  assert (select purchase_price=100 and brand='테스트' and model=model_name from public.owned_items where id=imported);
  imported := public.import_owned_purchase(listings[6]);
  assert (select purchase_price is null from public.owned_items where id=imported);
  assert (select count(*) from public.get_my_used_trade_prices(listings) where confirmed_at is not null)=5;
  perform pg_temp.member(seller);
  perform public.propose_used_trade_price(listings[1],100);
  perform pg_temp.denied(format('select public.propose_used_trade_price(%L,101)',listings[1]),'P0001');
  perform public.propose_used_trade_price(listings[6],0);
  assert (select amount from public.get_my_used_trade_prices(array[listings[6]]))=0;
  perform pg_temp.member(buyer);
  perform pg_temp.denied(format('select public.confirm_used_trade_price(%L,600)',listings[6]),'P0001');
  perform public.confirm_used_trade_price(listings[6],0);
  assert (select purchase_price=0 and not purchase_price_edited from public.owned_items where id=imported);
  reset role;
  set local role service_role;
  perform public.record_used_analysis_metric(true,model_name,100,12,8,0.002);
  perform public.record_used_analysis_metric(false,model_name,30);
  reset role;
  assert (select completed=1 and failed=1 and latency_ms=130 and input_tokens=12 and output_tokens=8
       and priced_calls=1 and estimated_usd=0.002 from private.used_analysis_daily where day=test_day and model=model_name);
  select jsonb_object_agg(kind,total-coalesce((baseline->>kind)::int,0)) into actual
    from private.used_feature_daily where day=test_day;
  assert actual @> '{"listing_draft_created":1,"listing_published":6,"owned_listing_published":1,"trade_completed":6,"owned_item_created":6,"ai_analysis_started":1,"owned_registration_timed":2}'::jsonb;
  assert (select elapsed_seconds - prior_elapsed = 80 from private.used_feature_daily
    where day=test_day and kind='owned_registration_timed');
end;
$$;
rollback;
