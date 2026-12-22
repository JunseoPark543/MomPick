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
declare link uuid; summary jsonb; first_use timestamptz;
begin
  begin
    perform public.partner_dashboard();
    assert false, '일반 회원이 기관 통계를 열람함';
  exception when raise_exception then assert sqlerrm like '관리자%'; end;
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930003',true);
  link:=public.manage_partner_guide('시험 기관','종로구','시험용 안내','첫 방문 선물');
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930001',true);
  assert (select count(*)=1 from public.open_partner_guide(link));
  perform public.record_member_week(link);
  perform public.record_member_week(link);
  first_use:=public.use_partner_offer(link);
  assert first_use is not null and public.use_partner_offer(link)=first_use;
  perform set_config('request.jwt.claim.sub','f6b7fd14-654b-429a-843c-3b0343930003',true);
  summary:=public.partner_dashboard();
  assert exists(select from jsonb_array_elements(summary->'guides') g
    where g->>'id'=link::text and g->>'views'='1' and g->>'joins'='1' and g->>'uses'='1');
  perform public.manage_partner_guide('','','','',link,false);
  assert not exists(select from public.open_partner_guide(link));
end;
$$;
reset role;
update private.activity_weeks set latest=latest-7 where member_id='f6b7fd14-654b-429a-843c-3b0343930001';
set local role authenticated;
set local request.jwt.claim.sub='f6b7fd14-654b-429a-843c-3b0343930001';
select public.record_member_week();
set local request.jwt.claim.sub='f6b7fd14-654b-429a-843c-3b0343930003';
do $$ begin assert (public.partner_dashboard()->>'returned')::int>0; end $$;
rollback;
