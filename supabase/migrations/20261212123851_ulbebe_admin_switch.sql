-- 울베베는 관리자가 명시적으로 켜기 전까지 사용할 수 없다.
insert into public.app_settings(key, value, description)
values ('ulbebe_chat_enabled', 'false'::jsonb, '울베베 채팅 사용 여부')
on conflict (key) do nothing;

alter table public.app_settings add constraint ulbebe_chat_enabled_boolean
  check (key <> 'ulbebe_chat_enabled' or jsonb_typeof(value) = 'boolean');

-- 스위치 확인과 사용량 차감을 같은 트랜잭션에서 수행한다.
create function public.reserve_ulbebe_chat_status()
returns text language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  today_kst date := (now() at time zone 'Asia/Seoul')::date;
  daily_limit integer := public.setting_int('ulbebe_chat_daily_limit', 30);
begin
  if member_id is null or daily_limit <= 0 then return 'unavailable'; end if;
  perform 1 from public.app_settings where key = 'ulbebe_chat_enabled' and value = 'true'::jsonb for share;
  if not found then return 'unavailable'; end if;
  insert into private.ulbebe_chat_usage as usage(user_id, usage_day, attempts)
  values (member_id, today_kst, 1)
  on conflict (user_id) do update set usage_day = excluded.usage_day,
    attempts = case when usage.usage_day = excluded.usage_day then usage.attempts + 1 else 1 end
  where usage.usage_day < excluded.usage_day
    or (usage.usage_day = excluded.usage_day and usage.attempts < daily_limit);
  if found then return 'ok'; end if;
  return 'daily_limit';
end;
$$;
revoke all on function public.reserve_ulbebe_chat_status() from public, anon;
grant execute on function public.reserve_ulbebe_chat_status() to authenticated;

-- 기존 함수로 호출해도 같은 스위치를 지킨다.
create or replace function public.reserve_ulbebe_chat()
returns boolean language sql security definer set search_path = '' as $$
  select public.reserve_ulbebe_chat_status() = 'ok';
$$;
