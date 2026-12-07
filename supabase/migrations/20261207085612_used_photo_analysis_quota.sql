-- 사진이나 분석 결과를 보관하지 않고, 회원당 마지막 사용일의 요청 수만 남긴다.
create schema if not exists private;

create table private.used_photo_analysis_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  usage_day date not null,
  attempts integer not null check (attempts > 0)
);

alter table private.used_photo_analysis_usage enable row level security;
-- 직접 읽기·쓰기 정책은 없다. 사용 횟수 변경은 아래 함수로만 허용한다.
revoke all on private.used_photo_analysis_usage from public, anon, authenticated;

insert into public.app_settings (key, value, description)
values ('used_photo_analysis_daily_limit', '5'::jsonb, '회원 한 명의 하루 중고 사진 AI 분석 요청 한도 (한국 시간 기준)')
on conflict (key) do nothing;

create function public.reserve_used_photo_analysis()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_id uuid := auth.uid();
  today_kst date := (now() at time zone 'Asia/Seoul')::date;
  daily_limit integer := public.setting_int('used_photo_analysis_daily_limit', 5);
begin
  if member_id is null or daily_limit <= 0 then
    return false;
  end if;

  insert into private.used_photo_analysis_usage as usage (user_id, usage_day, attempts)
  values (member_id, today_kst, 1)
  on conflict (user_id) do update
    set usage_day = excluded.usage_day,
        attempts = case when usage.usage_day = excluded.usage_day then usage.attempts + 1 else 1 end
    where usage.usage_day < excluded.usage_day
       or (usage.usage_day = excluded.usage_day and usage.attempts < daily_limit);
  return found;
end;
$$;

revoke all on function public.reserve_used_photo_analysis() from public, anon;
grant execute on function public.reserve_used_photo_analysis() to authenticated;
