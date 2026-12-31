-- 격리 DB에서 실행하고 테스트 자료와 설정을 되돌린다.
begin;
do $$
declare
  admin_user uuid := gen_random_uuid();
  member_id uuid := gen_random_uuid();
  count_changed integer;
  started integer;
begin
  insert into auth.users(id,raw_user_meta_data) values
    (admin_user,'{"adult_confirmed":true,"terms_agreed":true}'::jsonb),
    (member_id,'{"adult_confirmed":true,"terms_agreed":true}'::jsonb);
  insert into public.admin_users(user_id) values (admin_user);

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member_id,'role','authenticated','aal','aal2')::text,true);
  set local role authenticated;
  update public.app_settings set value = 'false' where key = 'used_photo_analysis_enabled';
  get diagnostics count_changed = row_count;
  assert count_changed = 0, '일반 회원은 스위치를 바꿀 수 없다';
  reset role;

  perform set_config('request.jwt.claim.sub',admin_user::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_user,'role','authenticated','aal','aal2')::text,true);
  set local role authenticated;
  update public.app_settings set value = 'false' where key = 'used_photo_analysis_enabled';
  get diagnostics count_changed = row_count;
  assert count_changed = 1, '관리자가 끌 수 있다';
  begin
    update public.app_settings set value = '"잘못된 값"' where key = 'used_photo_analysis_enabled';
    raise exception '잘못된 값이 저장됐다';
  exception when check_violation then null;
  end;
  reset role;
  assert exists(select 1 from public.admin_actions where admin_id = admin_user
    and target_table = 'app_settings' and target_id = 'used_photo_analysis_enabled'), '변경 기록을 남긴다';
  select coalesce(sum(total),0)::integer into started from private.used_feature_daily where kind = 'ai_analysis_started';

  perform set_config('request.jwt.claim.sub',member_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member_id,'role','authenticated','aal','aal2')::text,true);
  set local role authenticated;
  assert public.reserve_used_photo_analysis_status() = 'unavailable', '꺼진 상태에서 새 분석이 중단된다';
  assert not public.reserve_used_photo_analysis(), '이전 함수도 차단한다';
  reset role;
  assert (select coalesce(sum(total),0) from private.used_feature_daily where kind = 'ai_analysis_started') = started,
    '꺼진 상태에서 이용 횟수를 차감하지 않는다';

  perform set_config('request.jwt.claim.sub',admin_user::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_user,'role','authenticated','aal','aal2')::text,true);
  set local role authenticated;
  update public.app_settings set value = 'true' where key = 'used_photo_analysis_enabled';
  reset role;
  perform set_config('request.jwt.claim.sub',member_id::text,true);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',member_id,'role','authenticated','aal','aal2')::text,true);
  set local role authenticated;
  assert public.reserve_used_photo_analysis_status() = 'ok', '켜면 분석이 다시 시작된다';
  reset role;
end;
$$;
rollback;
