-- 공개 판매 양식에서 판매자가 확인한 식별 정보만 비교한다.
create index used_public_model_idx on public.used_items
  (category,lower(trim(listing_brand)),lower(trim(listing_model)))
  where not is_hidden and status in ('selling','sold');

create table private.used_trade_prices (
  item_id uuid primary key references public.used_items(id) on delete cascade,
  amount integer not null check (amount between 0 and 100000000),
  confirmed_at timestamptz
);
alter table private.used_trade_prices enable row level security;
revoke all on private.used_trade_prices from public, anon, authenticated;

create function public.propose_used_trade_price(p_item_id uuid, p_amount integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_amount is null or p_amount not between 0 and 100000000 then raise exception '금액을 확인해 주세요.'; end if;
  perform 1 from public.used_items where id = p_item_id and seller_id = auth.uid() and status = 'sold'
    and sold_at is not null and buyer_id is not null and buyer_id <> seller_id and not is_hidden for share;
  if not found then raise exception '판매한 거래를 찾을 수 없어요.'; end if;
  insert into private.used_trade_prices(item_id, amount) values (p_item_id, p_amount)
    on conflict (item_id) do update set amount = excluded.amount where used_trade_prices.confirmed_at is null;
  if not found and not exists(select 1 from private.used_trade_prices where item_id = p_item_id and amount = p_amount)
    then raise exception '양측이 확인한 금액은 바꿀 수 없어요.'; end if;
end;
$$;
create function public.confirm_used_trade_price(p_item_id uuid, p_amount integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.used_items where id = p_item_id and buyer_id = auth.uid() and status = 'sold'
    and sold_at is not null and seller_id <> buyer_id and not is_hidden for update;
  if not found then raise exception '구매한 거래를 찾을 수 없어요.'; end if;
  update private.used_trade_prices set confirmed_at = coalesce(confirmed_at,now())
    where item_id = p_item_id and amount = p_amount;
  if not found then raise exception '판매자가 입력한 금액을 다시 확인해 주세요.'; end if;
  -- 구매 상품 가져오기와 같은 매물 행을 잠근다. 어느 쪽이 먼저 끝나도 확인된 금액을 받는다.
  update public.owned_items set purchase_price = p_amount
    where owner_id = (select auth.uid()) and source_purchase_id = p_item_id
      and purchase_price is null and not purchase_price_edited;
end;
$$;
create function public.get_my_used_trade_prices(p_item_ids uuid[])
returns table(item_id uuid, amount integer, confirmed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.item_id, p.amount, p.confirmed_at from private.used_trade_prices p
  join public.used_items u on u.id = p.item_id
  where auth.uid() in (u.buyer_id,u.seller_id) and not u.is_hidden and u.status = 'sold'
    and u.id = any(p_item_ids[1:50]);
$$;
create or replace function private.confirmed_owned_purchase_price(p_listing_id uuid, p_buyer_id uuid)
returns integer language sql stable set search_path = '' as $$
  select p.amount from private.used_trade_prices p join public.used_items u on u.id = p.item_id
  where p.confirmed_at is not null and u.id = p_listing_id and u.buyer_id = p_buyer_id
    and u.buyer_id = auth.uid() and u.status = 'sold' and not u.is_hidden;
$$;
revoke all on function public.propose_used_trade_price(uuid,integer), public.confirm_used_trade_price(uuid,integer),
  public.get_my_used_trade_prices(uuid[]) from public,anon;
grant execute on function public.propose_used_trade_price(uuid,integer), public.confirm_used_trade_price(uuid,integer),
  public.get_my_used_trade_prices(uuid[]) to authenticated;

-- 화면 행동과 실제 DB 변경을 구분한다. 날짜별 집계에는 회원 ID나 상품 내용이 없다.
create table private.used_feature_daily (
  day date not null, kind text not null, total bigint not null default 0,
  elapsed_seconds bigint not null default 0, primary key(day,kind)
);
create table private.used_analysis_daily (
  day date not null, model text not null, completed bigint not null, failed bigint not null,
  latency_ms bigint not null, input_tokens bigint not null, output_tokens bigint not null,
  priced_calls bigint not null, estimated_usd numeric not null, primary key(day,model)
);
alter table private.used_feature_daily enable row level security;
alter table private.used_analysis_daily enable row level security;
revoke all on private.used_feature_daily, private.used_analysis_daily from public,anon,authenticated;
create function private.count_used_event(kind text) returns void
language sql set search_path = '' as $$
  insert into private.used_feature_daily(day,kind,total) values ((now() at time zone 'Asia/Seoul')::date,$1,1)
  on conflict (day,kind) do update set total = used_feature_daily.total + 1;
$$;
revoke all on function private.count_used_event(text) from public,anon,authenticated;
create function public.record_used_event(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_kind is null or p_kind not in ('listing_draft_created','ai_result_edited',
    'recommendation_shown','recommendation_acted','recommendation_dismissed','switch_plan_started')
    then raise exception '기록할 수 없는 항목이에요.'; end if;
  perform private.count_used_event(p_kind);
end;
$$;
create function private.count_used_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.count_used_event(tg_argv[0]);
  return null;
end;
$$;
revoke all on function private.count_used_change() from public,anon,authenticated;
create trigger count_owned_creation after insert on public.owned_items for each row execute function private.count_used_change('owned_item_created');
create trigger count_analysis_reservation after insert or update of attempts on private.used_photo_analysis_usage
  for each row execute function private.count_used_change('ai_analysis_started');
create trigger count_used_publication after insert on public.used_items for each row execute function private.count_used_change('listing_published');
create trigger count_owned_publication after insert on public.used_items for each row when(new.owned_item_id is not null)
  execute function private.count_used_change('owned_listing_published');
create trigger count_used_sale after update of status on public.used_items for each row
  when(new.status = 'sold' and old.status <> 'sold') execute function private.count_used_change('trade_completed');
revoke all on function public.record_used_event(text) from public,anon;
grant execute on function public.record_used_event(text) to authenticated;
create function public.record_used_registration_time(p_kind text, p_seconds integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or p_seconds is null or p_seconds not between 0 and 86400 or p_kind is null
    or p_kind not in ('owned_registration_timed','listing_registration_timed') then raise exception 'Invalid registration timing'; end if;
  insert into private.used_feature_daily(day,kind,total,elapsed_seconds)
    values ((now() at time zone 'Asia/Seoul')::date,p_kind,1,p_seconds)
  on conflict (day,kind) do update set total = used_feature_daily.total + 1,
    elapsed_seconds = used_feature_daily.elapsed_seconds + excluded.elapsed_seconds;
end;
$$;
revoke all on function public.record_used_registration_time(text,integer) from public,anon;
grant execute on function public.record_used_registration_time(text,integer) to authenticated;

create function public.record_used_analysis_metric(p_ok boolean,p_model text,p_latency integer,
  p_input integer default null,p_output integer default null,p_cost numeric default null)
returns void language sql security definer set search_path = '' as $$
  insert into private.used_analysis_daily values ((now() at time zone 'Asia/Seoul')::date,left(p_model,120),
    p_ok::int,(not p_ok)::int,greatest(p_latency,0),greatest(p_input,0),greatest(p_output,0),
    (p_cost is not null)::int,greatest(p_cost,0))
  on conflict (day,model) do update set completed = used_analysis_daily.completed + excluded.completed,
    failed = used_analysis_daily.failed + excluded.failed, latency_ms = used_analysis_daily.latency_ms + excluded.latency_ms,
    input_tokens = used_analysis_daily.input_tokens + excluded.input_tokens,
    output_tokens = used_analysis_daily.output_tokens + excluded.output_tokens,
    priced_calls = used_analysis_daily.priced_calls + excluded.priced_calls,
    estimated_usd = used_analysis_daily.estimated_usd + excluded.estimated_usd;
$$;
revoke all on function public.record_used_analysis_metric(boolean,text,integer,integer,integer,numeric) from public,anon,authenticated;
grant execute on function public.record_used_analysis_metric(boolean,text,integer,integer,integer,numeric) to service_role;
