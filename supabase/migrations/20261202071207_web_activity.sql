create table public.web_activity_events (
  recorded_on date not null default ((statement_timestamp() at time zone 'Asia/Seoul')::date),
  kind text not null check (kind in ('buyer_login', 'buyer_visit', 'partner_visit')),
  event_key uuid not null,
  primary key (recorded_on, kind, event_key)
);

-- 같은 로그인 세션은 다시 기록해도 한 번만 센다.
create unique index web_activity_events_login_once
  on public.web_activity_events (event_key)
  where kind = 'buyer_login';

alter table public.web_activity_events enable row level security;
revoke all on public.web_activity_events from public, anon, authenticated;
grant insert (kind, event_key) on public.web_activity_events to anon, authenticated;
grant select (recorded_on, kind) on public.web_activity_events to authenticated;

create policy "구매자 웹과 입점 안내 방문 기록"
  on public.web_activity_events for insert to anon, authenticated
  with check (kind in ('buyer_visit', 'partner_visit'));

create policy "본인 로그인 세션의 기록"
  on public.web_activity_events for insert to authenticated
  with check (
    kind = 'buyer_login'
    and (select auth.uid()) is not null
    and event_key::text = (select auth.jwt() ->> 'session_id')
  );

create policy "관리자가 방문 통계 읽기"
  on public.web_activity_events for select to authenticated
  using ((select public.is_admin()));

create function public.record_web_activity(p_kind text, p_visit_key uuid default null)
returns void
language sql
set search_path = ''
as $$
  insert into public.web_activity_events (kind, event_key)
  values (
    p_kind,
    case when p_kind = 'buyer_login' then (auth.jwt() ->> 'session_id')::uuid else p_visit_key end
  )
  on conflict do nothing;
$$;

revoke all on function public.record_web_activity(text, uuid) from public;
grant execute on function public.record_web_activity(text, uuid) to anon, authenticated;

create function public.web_activity_summary()
returns table (kind text, today bigint, last_7_days bigint, last_30_days bigint)
language sql
stable
set search_path = ''
as $$
  select
    metrics.kind,
    count(*) filter (where events.recorded_on = dates.today),
    count(*) filter (where events.recorded_on >= dates.today - 6),
    count(events.recorded_on)
  from (values ('buyer_login'), ('buyer_visit'), ('partner_visit')) as metrics(kind)
  cross join (select (statement_timestamp() at time zone 'Asia/Seoul')::date as today) as dates
  left join public.web_activity_events as events
    on events.kind = metrics.kind
    and events.recorded_on between dates.today - 29 and dates.today
  where (select public.is_admin())
  group by metrics.kind;
$$;

revoke all on function public.web_activity_summary() from public, anon;
grant execute on function public.web_activity_summary() to authenticated;
