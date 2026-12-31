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
  assert not has_function_privilege('authenticated','public.apply_perk(text)','execute');
  assert not has_function_privilege('authenticated','public.refresh_my_level()','execute');
  assert not has_function_privilege('authenticated','public.subscribe_product(uuid,integer,integer,text,text,text,text)','execute');
  assert not has_function_privilege('authenticated','public.request_sterilization(text[],date,text,text,text,text,text,uuid)','execute');
  assert not has_function_privilege('authenticated','public.place_order(jsonb,uuid,text,text,text,text,text)','execute');
  begin
    insert into public.used_items(title,category,price,condition,image_paths,safe_pay_available)
      values('시험용 장난감','toy',1000,'good',array['test.jpg'],true);
    assert false, '모의 결제 매물 등록';
  exception when check_violation then assert sqlerrm like '%used_direct_only%'; end;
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
  insert into public.chat_messages(room_id,body) select room,'거래 문의 '||n from generate_series(1,23) n;
  insert into public.blocks(blocked_id) values('f6b7fd14-654b-429a-843c-3b0343930001');
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930001',true);
  begin
    insert into public.chat_messages(room_id,body) values(room,'차단 중');
    assert false,'차단 중 채팅 전송';
  exception when insufficient_privilege then null; end;
  begin
    perform public.complete_used_trade(room,'direct');
    assert false,'차단 중 거래 완료';
  exception when raise_exception then assert sqlerrm like '이 대화%'; end;
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930002',true);
  delete from public.blocks where blocked_id='f6b7fd14-654b-429a-843c-3b0343930001';
  insert into public.reports(chat_room_id,reason) values(room,'fraud') returning id into report;
  begin
    insert into public.reports(chat_room_id,reason) values(room,'fraud');
    assert false,'같은 신고자의 중복 채팅 신고';
  exception when unique_violation then null; end;
  begin
    perform public.active_trade_holds();
    assert false,'일반 회원의 제한 목록 열람';
  exception when raise_exception then assert sqlerrm like '관리자%'; end;
  begin
    perform public.trade_report_context(report);
    assert false, '일반 회원의 신고 관리';
  exception when raise_exception then assert sqlerrm like '관리자%'; end;
  begin
    perform public.manage_trade_hold(report,'회원의 제한 시도',1);
    assert false,'일반 회원이 거래를 제한함';
  exception when raise_exception then assert sqlerrm like '관리자%'; end;
  begin
    perform public.release_trade_hold('f6b7fd14-654b-429a-843c-3b0343930001',now(),'회원의 해제 시도');
    assert false,'일반 회원이 제한을 해제함';
  exception when raise_exception then assert sqlerrm like '관리자%'; end;
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930003',true);
  assert not exists(select from public.chat_messages where room_id=room);
  select * into ctx from public.trade_report_context(report);
  assert ctx.reporter_count=1 and jsonb_array_length(ctx.excerpts)=20;
  perform public.manage_trade_hold(report,'시험 조치',1);
  assert (select jsonb_array_length(excerpts)=0 from public.trade_report_context(report));
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930004',true);
  begin
    insert into public.chat_rooms(item_id) values(item);
    assert false,'제한된 판매자와 새 대화';
  exception when sqlstate 'P0022' then null; end;
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930001',true);
  begin
    insert into public.used_items(title,category,price,condition,image_paths)
      values('제한 중 등록','toy',1000,'good',array['test.jpg']);
    assert false,'제한 중 판매글 등록';
  exception when sqlstate 'P0022' then null; end;
  begin
    update public.used_items set status='reserved' where id=item;
    assert false,'제한 중 예약';
  exception when sqlstate 'P0022' then null; end;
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
  perform public.manage_trade_hold(report,'추가 확인',3);
  select * into strict ctx from public.active_trade_holds() where member_id='f6b7fd14-654b-429a-843c-3b0343930001';
  begin
    perform public.release_trade_hold(ctx.member_id,ctx.expires_at-interval '1 day','이전 요청');
    assert false,'바뀐 제한을 해제함';
  exception when raise_exception then assert sqlerrm like '제한이 변경%'; end;
  perform public.release_trade_hold(ctx.member_id,ctx.expires_at,'별도 목록에서 해제');
  assert not exists(select from public.active_trade_holds() where member_id=ctx.member_id);
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930001',true);
  begin
    perform public.complete_used_trade(room,'safe');
    assert false,'모의 거래가 열림';
  exception when raise_exception then assert sqlerrm like '현재는%'; end;
  begin
    perform public.complete_used_trade(room,'direct','00000000-0000-0000-0000-000000000001');
    assert false,'거래 수수료 쿠폰 적용';
  exception when raise_exception then assert sqlerrm like '현재는%'; end;
  insert into public.chat_messages(room_id,body) values(room,'거래 확인');
  assert public.complete_used_trade(room,'direct')=0;
  assert (select status='sold' and fee_amount=0 from public.used_items where id=item);
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930003',true);
  perform public.manage_trade_hold(report,'신고가 지워진 경우 확인',1);
end;
$$;
reset role;
delete from public.reports where reporter_id='f6b7fd14-654b-429a-843c-3b0343930002';
set local role authenticated;
set local request.jwt.claim.sub='f6b7fd14-654b-429a-843c-3b0343930003';
do $$
declare ctx record;
begin
  select * into strict ctx from public.active_trade_holds() where member_id='f6b7fd14-654b-429a-843c-3b0343930001';
  perform public.release_trade_hold(ctx.member_id,ctx.expires_at,'신고 삭제 이후 해제');
  assert not exists(select from public.active_trade_holds() where member_id=ctx.member_id);
end;
$$;
rollback;
