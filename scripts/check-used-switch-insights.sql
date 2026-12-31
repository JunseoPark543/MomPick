-- 로컬 DB 전용. 격리된 샘플 회원과 매물을 만들고 끝에서 전체 롤백한다.
begin;
create function pg_temp.expect(value boolean, label text) returns void language plpgsql as $$
begin
  if value is distinct from true then raise exception '검증 실패 (%)', label; end if;
end;
$$;
do $$
declare
  member uuid := gen_random_uuid(); seller uuid := gen_random_uuid(); blocked uuid := gen_random_uuid();
  source uuid := gen_random_uuid(); prompt uuid := gen_random_uuid();
  target uuid := gen_random_uuid(); age_limited uuid := gen_random_uuid(); listing uuid;
  district text := (select code from public.neighborhoods limit 1);
  report jsonb; snapshot jsonb; i integer;
  purchase_start bigint; sale_start bigint; sale_listing uuid;
begin
  if district is null then raise exception '로컬 동네 시드가 필요해요'; end if;
  insert into auth.users(id,raw_user_meta_data) select uid,'{"adult_confirmed":true,"terms_agreed":true}'::jsonb
    from unnest(array[member,seller,blocked]) uid;
  update public.profiles set neighborhood_code = district where id in (member,seller,blocked);
  insert into public.children(parent_id,birth_month) values(member,(date_trunc('month',now() at time zone 'Asia/Seoul') - interval '10 months')::date);
  insert into public.blocks(blocker_id,blocked_id) values(blocked,member);
  insert into public.owned_items(id,owner_id,title,brand,model,category,usage_status,notifications_enabled)
    values(source,member,'테스트 완구','검증 브랜드','검증 모델','toy','not_in_use',false),
          (prompt,member,'테스트 옷',null,null,'clothes','unknown',true);
  insert into public.used_items(id,seller_id,title,price,status,category,condition,image_paths,is_hidden,listing_brand,listing_model,usage_period,recall_reviewed,accident_free)
    values(target,seller,'이번 달 도서',500,'selling','book','used',array['sample.jpg'],false,'검증','도서','6개월',true,true),
      (age_limited,seller,'월령 대상 외',1,'selling','feeding','used',array['sample.jpg'],false,'검증','식기','6개월',true,true),
      (gen_random_uuid(),member,'자기 매물',1,'selling','book','used',array['sample.jpg'],false,null,null,'6개월',true,true),
      (gen_random_uuid(),blocked,'차단 매물',1,'selling','book','used',array['sample.jpg'],false,null,null,'6개월',true,true),
      (gen_random_uuid(),seller,'숨김 매물',1,'selling','book','used',array['sample.jpg'],true,null,null,'6개월',true,true),
      (gen_random_uuid(),seller,'예약 매물',1,'reserved','book','used',array['sample.jpg'],false,null,null,'6개월',true,true),
      (gen_random_uuid(),seller,'안전 민감 분류',1,'selling','carseat','used',array['sample.jpg'],false,null,null,'6개월',true,true),
      (gen_random_uuid(),seller,'다른 분류 같은 모델',1,'selling','etc','used',array['sample.jpg'],false,'검증 브랜드','검증 모델','6개월',true,true);
  insert into private.used_manufacturer_age values
    ('book','검증','도서',6,12,'https://maker.example/book'),('feeding','검증','식기',18,null,'https://maker.example/feeding');
  perform set_config('request.jwt.claim.sub',member::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member,'role','authenticated','aal','aal2')::text,true);
  set local role authenticated;
  perform pg_temp.expect(public.find_used_model_reference(' 검증 ',' 도서 ','book') = 'https://maker.example/book','제조사 원문 정확 일치');
  perform pg_temp.expect(public.find_used_model_reference('검증','도서','toy') is null and
    public.find_used_model_reference('검증','도','book') is null,'제조사 원문 다른 분류·부분 일치 제외');
  report := public.get_used_insights();
  perform pg_temp.expect(jsonb_array_length(report->'candidates') = 1 and report#>>'{candidates,0,id}' = target::text,'노출·차단·자기 매물·중복·제조사 월령 필터');
  snapshot := public.get_owned_summary();
  perform pg_temp.expect(snapshot->>'recoveryCount'='0' and snapshot->'recoveryTotal'='null'::jsonb,'대상 없을 때 총액 미계산');
  perform pg_temp.expect(report#>>'{candidates,0,reason_code}' = 'manufacturer_age','확인된 월령 근거');
  perform pg_temp.expect(report->'prompt' = 'null'::jsonb and report#>>'{settings,reminders}' = 'false','알림 기본 해제');
  report := public.change_used_insights('reminders','{"enabled":true}');
  perform pg_temp.expect(report#>>'{prompt,id}' = prompt::text,'알림 동의');
  report := public.change_used_insights('snooze',jsonb_build_object('owned',prompt));
  perform pg_temp.expect(report->'prompt' = 'null'::jsonb,'나중에 응답');
  report := public.change_used_insights('reminders','{"enabled":false}');
  report := public.change_used_insights('reminders','{"enabled":true}');
  perform pg_temp.expect(report->'prompt' = 'null'::jsonb,'다시 켜도 빈도 제한');
  reset role;
  update private.used_switch_settings set last_prompt_at=now()-interval '8 days' where owner_id=member;
  update public.owned_items set snoozed_until=now()-interval '1 day' where id=prompt;
  set local role authenticated;
  report := public.get_used_insights();
  perform pg_temp.expect(report#>>'{prompt,id}'=prompt::text,'일주일 뒤 알림');
  report := public.change_used_insights('in_use',jsonb_build_object('owned',prompt));
  reset role;
  update private.used_switch_settings set last_prompt_at=now()-interval '8 days' where owner_id=member;
  set local role authenticated;
  perform pg_temp.expect(public.get_used_insights()->'prompt'='null'::jsonb,'사용 중 30일 제한');
  report := public.change_used_insights('preferences','{"maxPrice":0,"category":"book"}');
  perform pg_temp.expect(jsonb_array_length(report->'candidates') = 0,'0원 예산');
  report := public.change_used_insights('preferences','{"maxPrice":500,"category":"book"}');
  report := public.change_used_insights('plan',jsonb_build_object('owned',source,'item',target));
  perform pg_temp.expect(report#>>'{plan,candidate,id}' = target::text and (report#>>'{month,plans}')::integer = 1,'실제 매물 계획·월간 집계');
  report := public.change_used_insights('plan',jsonb_build_object('owned',source,'item',target));
  perform pg_temp.expect((report#>>'{month,plans}')::integer = 1,'중복 요청');
  reset role;
  update public.used_items set status='reserved' where id=target;
  set local role authenticated;
  report := public.get_used_insights();
  perform pg_temp.expect(report#>'{plan,candidate}' = 'null'::jsonb,'시작한 계획도 매물 상태 재조회');
  report := public.change_used_insights('end_plan',jsonb_build_object('plan',report#>>'{plan,id}'));
  reset role;
  update public.used_items set status='selling' where id=target;
  set local role authenticated;
  report := public.change_used_insights('hide',jsonb_build_object('item',target));
  perform pg_temp.expect(jsonb_array_length(public.get_used_insights()->'candidates') = 0,'후보 숨김 유지');
  begin
    perform public.change_used_insights('plan',jsonb_build_object('owned',source,'item',target));
    raise exception '숨긴 후보로 계획을 만들었어요';
  exception when raise_exception then
    if sqlerrm = '숨긴 후보로 계획을 만들었어요' then raise; end if;
  end;
  reset role;
  insert into public.used_items(seller_id,title,category,condition,status,price,image_paths)
    values(seller,'모델 확인 전','book','used','selling',300,array['test.jpg']);
  set local role authenticated;
  report := public.get_used_insights();
  perform pg_temp.expect(report#>>'{candidates,0,reason_code}'='preferred_category' and report#>'{candidates,0,source_url}'='null'::jsonb,'제조사 근거 없는 월령 추천 차단');
  report := public.change_used_insights('preferences','{}');
  perform pg_temp.expect(report#>>'{candidates,0,reason_code}'='unowned_category','분류 기준 추천');
  reset role;
  for i in 1..6 loop
    listing := gen_random_uuid();
    insert into public.used_items(id,seller_id,buyer_id,title,category,condition,status,price,image_paths,sold_at,listing_brand,listing_model)
      values(listing,seller,member,'거래 확인 테스트','toy','used','sold',999999,array['test.jpg'],now(),'검증 브랜드','검증 모델');
    if i < 6 then
      insert into private.used_trade_prices(item_id,amount,confirmed_at) values(listing,i*100,now());
    end if;
    insert into public.used_items(seller_id,title,category,condition,status,price,image_paths,created_at,listing_brand,listing_model)
      values(seller,'희망가 테스트','toy','used','selling',i*10000,array['test.jpg'],
        case when i = 6 then now() - interval '91 days' else now() end,'검증 브랜드','검증 모델');
    if i = 4 then
      snapshot := public.get_owned_price_insight(source);
      perform pg_temp.expect(snapshot->'prices' = '{}'::jsonb,'각각 5건 미만 비공개');
    end if;
  end loop;
  set local role authenticated;
  snapshot := public.get_owned_price_insight(source);
  perform pg_temp.expect(snapshot#>>'{prices,closed,median}' = '300' and snapshot#>>'{prices,closed,count}' = '5','실거래가 중앙값·미확인 제외');
  perform pg_temp.expect(snapshot#>>'{prices,asking,median}' = '30000' and snapshot#>>'{prices,asking,count}' = '5','희망가 별도·90일 이전 제외');
  perform pg_temp.expect(snapshot#>>'{prices,closed,low}' = '100' and snapshot#>>'{prices,closed,high}' = '500','가격 범위');
  report := public.get_owned_summary();
  perform pg_temp.expect(report->>'recoveryCount' = '1' and report->>'recoveryTotal' = '300','근거 있는 상품만 회수 총액 집계');
  reset role;
  insert into public.owned_items(owner_id,title,brand,model,category,usage_status,listing_status)
    values(member,'같은 모델 하나 더','검증 브랜드','검증 모델','toy','in_use',null),
          (member,'판매된 내 용품','검증 브랜드','검증 모델','toy','not_in_use','sold');
  set local role authenticated;
  report := public.get_owned_summary();
  perform pg_temp.expect(report->>'recoveryCount' = '2' and report->>'recoveryTotal' = '600','동일 모델 수량·판매완료 제외');
  perform set_config('request.jwt.claim.sub',blocked::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',blocked,'role','authenticated','aal','aal2')::text,true);
  perform pg_temp.expect(public.get_owned_price_insight(source) is null,'다른 회원 가격 조회 차단');
  perform pg_temp.expect(public.get_used_insights()->'sources' = '[]'::jsonb,'다른 회원 보관함 보호');
  perform pg_temp.expect(not has_function_privilege('anon','public.get_used_insights(uuid)','execute'),'게스트 차단');
  perform pg_temp.expect(not has_function_privilege('anon','public.find_used_model_reference(text,text,text)','execute'),'게스트 원문 조회 제한');
  reset role;
  perform pg_temp.expect(not has_table_privilege('authenticated','private.used_switch_plans','select'),'교체 계획 직접 조회 차단');
  select coalesce(sum(total),0) into purchase_start from private.used_feature_daily where kind='switch_purchase_completed';
  select coalesce(sum(total),0) into sale_start from private.used_feature_daily where kind='switch_sale_completed';
  perform set_config('request.jwt.claim.sub',member::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member,'role','authenticated','aal','aal2')::text,true);
  insert into public.used_items(seller_id,title,category,condition,status,price,image_paths)
    values(seller,'계획 연결 대상','book','used','selling',300,array['test.jpg']) returning id into listing;
  set local role authenticated;
  report := public.change_used_insights('plan',jsonb_build_object('owned',source,'item',listing));
  reset role;
  update public.used_items set status='sold',buyer_id=member,sold_at=now() where id=age_limited;
  perform pg_temp.expect((select coalesce(sum(total),0) from private.used_feature_daily where kind='switch_purchase_completed')=purchase_start,'계획 밖 구매 제외');
  insert into public.used_items(seller_id,title,category,condition,status,price,image_paths,owned_item_id)
    values(member,'계획에서 선택한 보관함 물품','toy','used','selling',100,array['test.jpg'],source) returning id into sale_listing;
  update public.used_items set status='sold',buyer_id=member,sold_at=now() where id=listing;
  update public.used_items set status='sold',buyer_id=seller,sold_at=now() where id=sale_listing;
  update public.used_items set status='sold' where id in (sale_listing,listing);
  perform pg_temp.expect((select coalesce(sum(total),0) from private.used_feature_daily where kind='switch_purchase_completed')=purchase_start+1,'계획 구매 실제 완료 1회');
  perform pg_temp.expect((select coalesce(sum(total),0) from private.used_feature_daily where kind='switch_sale_completed')=sale_start+1,'계획 판매 실제 완료 1회');
  set local role authenticated;
  report := public.get_used_insights();
  perform pg_temp.expect(report#>>'{plan,saleCompleted}' = 'true' and report#>>'{plan,purchaseCompleted}' = 'true','양쪽 완료 확인');
  reset role;
end;
$$;
rollback;
