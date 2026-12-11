-- 대화 내용은 저장하지 않고, 회원별 일일 요청 횟수만 기록한다.
create table private.ulbebe_chat_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  usage_day date not null,
  attempts integer not null check (attempts > 0)
);
alter table private.ulbebe_chat_usage enable row level security;
revoke all on private.ulbebe_chat_usage from public, anon, authenticated;

insert into public.app_settings(key, value, description)
values ('ulbebe_chat_daily_limit', '30'::jsonb, '회원 한 명의 하루 울베베 채팅 요청 한도 (한국 시간 기준)')
on conflict (key) do nothing;

create function public.reserve_ulbebe_chat()
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  today_kst date := (now() at time zone 'Asia/Seoul')::date;
  daily_limit integer := public.setting_int('ulbebe_chat_daily_limit', 30);
begin
  if member_id is null or daily_limit <= 0 then return false; end if;
  insert into private.ulbebe_chat_usage as usage(user_id, usage_day, attempts)
  values (member_id, today_kst, 1)
  on conflict (user_id) do update set usage_day = excluded.usage_day,
    attempts = case when usage.usage_day = excluded.usage_day then usage.attempts + 1 else 1 end
  where usage.usage_day < excluded.usage_day
    or (usage.usage_day = excluded.usage_day and usage.attempts < daily_limit);
  return found;
end;
$$;
revoke all on function public.reserve_ulbebe_chat() from public, anon;
grant execute on function public.reserve_ulbebe_chat() to authenticated;

-- 재시도 시 같은 요청이 게시글이나 매물로 두 번 생성되지 않게 한다.
alter table public.posts add column agent_request_id uuid;
create unique index posts_agent_request_unique on public.posts(author_id, agent_request_id) where agent_request_id is not null;
grant insert (agent_request_id) on public.posts to authenticated;
alter table public.used_items add column agent_request_id uuid;
create unique index used_items_agent_request_unique on public.used_items(seller_id, agent_request_id) where agent_request_id is not null;
grant insert (agent_request_id) on public.used_items to authenticated;
