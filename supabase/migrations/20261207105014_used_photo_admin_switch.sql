-- 관리자만 바꿀 수 있는 설정과 기존 작업 기록을 사용한다.
insert into public.app_settings(key, value, description)
values ('used_photo_analysis_enabled', 'true'::jsonb, '중고 사진 AI 분석 사용 여부')
on conflict (key) do nothing;

alter table public.app_settings add constraint used_photo_analysis_enabled_boolean
  check (key <> 'used_photo_analysis_enabled' or jsonb_typeof(value) = 'boolean');

-- 설정 행을 잠가 관리자가 끈 이후의 요청은 한도 차감과 AI 호출을 모두 막는다.
create function public.reserve_used_photo_analysis_status()
returns text language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  today_kst date := (now() at time zone 'Asia/Seoul')::date;
  daily_limit integer := public.setting_int('used_photo_analysis_daily_limit', 5);
begin
  if member_id is null or daily_limit <= 0 then return 'unavailable'; end if;
  perform 1 from public.app_settings where key = 'used_photo_analysis_enabled' and value = 'true'::jsonb for share;
  if not found then return 'unavailable'; end if;
  insert into private.used_photo_analysis_usage as usage(user_id, usage_day, attempts)
  values (member_id, today_kst, 1)
  on conflict (user_id) do update set usage_day = excluded.usage_day,
    attempts = case when usage.usage_day = excluded.usage_day then usage.attempts + 1 else 1 end
  where usage.usage_day < excluded.usage_day
    or (usage.usage_day = excluded.usage_day and usage.attempts < daily_limit);
  if found then return 'ok'; end if;
  return 'daily_limit';
end;
$$;
revoke all on function public.reserve_used_photo_analysis_status() from public, anon;
grant execute on function public.reserve_used_photo_analysis_status() to authenticated;

-- 이전 함수의 반환 형식을 유지하면서 같은 설정과 한도를 적용한다.
create or replace function public.reserve_used_photo_analysis()
returns boolean language sql security definer set search_path = '' as $$
  select public.reserve_used_photo_analysis_status() = 'ok';
$$;
