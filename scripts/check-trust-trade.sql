-- 운영과 분리된 시험 DB 전용. 실제 사용자, 연락처, 메일을 사용하지 않는다.
begin;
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
declare item uuid; room uuid; report uuid; ctx record;
begin
  assert not has_function_privilege('authenticated','public.place_order(jsonb,uuid,text,text,text,text,text)','execute');
  begin
    insert into public.used_items(title,category,price,condition,image_paths)
      values('시험용 카시트','carseat',1000,'good',array['test.jpg']);
    assert false, '카시트 확인 생략';
  exception when raise_exception then assert sqlerrm like '사용 기간%'; end;
  insert into public.used_items(title,category,price,condition,image_paths,usage_period,recall_reviewed,accident_free)
    values('시험용 카시트','carseat',1000,'good',array['test.jpg'],'두 달',true,true) returning id into item;
  assert not (select safe_pay_available from public.used_items where id=item);
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930002',true);
  insert into public.chat_rooms(item_id) values(item) returning id into room;
  insert into public.chat_messages(room_id,body) values(room,'거래 문의');
  insert into public.reports(chat_room_id,reason) values(room,'fraud') returning id into report;
  begin
    perform public.trade_report_context(report);
    assert false, '일반 회원의 신고 관리';
  exception when raise_exception then assert sqlerrm like '관리자%'; end;
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930003',true);
  assert not exists(select from public.chat_messages where room_id=room);
  select * into ctx from public.trade_report_context(report);
  assert ctx.reporter_count=1 and jsonb_array_length(ctx.excerpts)=1;
  perform public.manage_trade_hold(report,'시험 조치',1);
  assert (select jsonb_array_length(excerpts)=0 from public.trade_report_context(report));
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930001',true);
  begin
    insert into public.chat_messages(room_id,body) values(room,'제한 중');
    assert false, '제한 중 메시지';
  exception when sqlstate 'P0022' then null; end;
  begin
    perform public.complete_used_trade(room,'direct');
    assert false, '제한 중 거래';
  exception when sqlstate 'P0022' then null; end;
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930003',true);
  perform public.manage_trade_hold(report,'제한 해제',0);
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930001',true);
  begin
    perform public.complete_used_trade(room,'safe');
    assert false,'모의 거래가 열림';
  exception when raise_exception then assert sqlerrm like '현재는%'; end;
  insert into public.chat_messages(room_id,body) values(room,'거래 확인');
  assert public.complete_used_trade(room,'direct')=0;
  assert (select status='sold' and fee_amount=0 from public.used_items where id=item);
end;
$$;
rollback;
