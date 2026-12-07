-- 개인 추천 설정, 숨김과 교체 계획은 로그인한 본인의 RPC로만 접근한다.
create schema if not exists private;

create table private.used_switch_settings (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  max_price integer check (max_price between 0 and 100000000),
  category text check (category in ('stroller','carrier','toy','clothes','feeding','book','etc')),
  reminders boolean not null default false,
  last_prompt_at timestamptz,
  prompt_id uuid references public.owned_items(id) on delete set null
);
create index used_switch_settings_prompt_idx on private.used_switch_settings(prompt_id) where prompt_id is not null;

create table private.used_hidden_suggestions (
  owner_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid not null references public.used_items(id) on delete cascade,
  reason_code text not null check (reason_code in ('manufacturer_age','preferred_category','unowned_category')),
  created_at timestamptz not null default now(),
  primary key (owner_id, item_id)
);
create index used_hidden_suggestions_item_idx on private.used_hidden_suggestions(item_id);

create table private.used_switch_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  owned_id uuid not null references public.owned_items(id) on delete cascade,
  item_id uuid not null references public.used_items(id) on delete cascade,
  reason_code text not null check (reason_code in ('manufacturer_age','preferred_category','unowned_category')),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  purchase_completed_at timestamptz,
  sale_completed_at timestamptz
);
create unique index used_switch_plans_active_idx on private.used_switch_plans(owner_id) where ended_at is null;
create index used_switch_plans_month_idx on private.used_switch_plans(owner_id, created_at);
create index used_switch_plans_owned_idx on private.used_switch_plans(owned_id);
create index used_switch_plans_item_idx on private.used_switch_plans(item_id);

-- 판매글의 실제 완료 상태 전환만 센다. 구매·판매 양쪽이 서로 다른 날에 끝날 수 있다.
create function private.count_switch_completion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update private.used_switch_plans set purchase_completed_at = new.sold_at
  where owner_id = new.buyer_id and item_id = new.id and ended_at is null and purchase_completed_at is null;
  if found then perform private.count_used_event('switch_purchase_completed'); end if;
  if new.owned_item_id is not null then
    update private.used_switch_plans set sale_completed_at = new.sold_at
    where owner_id = new.seller_id and owned_id = new.owned_item_id and ended_at is null and sale_completed_at is null;
    if found then perform private.count_used_event('switch_sale_completed'); end if;
  end if;
  return null;
end;
$$;
revoke all on function private.count_switch_completion() from public,anon,authenticated;
create trigger count_switch_trade after update of status on public.used_items for each row
  when(new.status = 'sold' and old.status <> 'sold' and new.sold_at is not null and new.buyer_id is not null)
  execute function private.count_switch_completion();

-- 운영자가 제조사 자료를 확인한 모델만 입력한다. 검증 자료가 없으면 월령을 추천 근거로 쓰지 않는다.
create table private.used_manufacturer_age (
  category text not null,
  brand_key text not null check (brand_key = lower(trim(brand_key)) and brand_key <> ''),
  model_key text not null check (model_key = lower(trim(model_key)) and model_key <> ''),
  min_months integer not null check (min_months >= 0),
  max_months integer check (max_months >= min_months),
  source_url text not null check (source_url like 'https://%'),
  primary key (category, brand_key, model_key)
);
alter table private.used_switch_settings enable row level security;
alter table private.used_hidden_suggestions enable row level security;
alter table private.used_switch_plans enable row level security;
alter table private.used_manufacturer_age enable row level security;
revoke all on private.used_switch_settings, private.used_hidden_suggestions, private.used_switch_plans,
  private.used_manufacturer_age from public, anon, authenticated;

-- 제조사 원문을 운영자가 확인해 등록한 정확한 모델에만 링크를 제공한다.
create function public.find_used_model_reference(p_brand text, p_model text, p_category text)
returns text language sql stable security definer set search_path = '' as $$
  select source_url from private.used_manufacturer_age
  where auth.uid() is not null and category = p_category and brand_key = lower(trim(p_brand)) and model_key = lower(trim(p_model));
$$;
revoke all on function public.find_used_model_reference(text,text,text) from public,anon;
grant execute on function public.find_used_model_reference(text,text,text) to authenticated;

-- 모든 노출 및 저장 시 같은 조건을 적용한다. 회원 간 양방향 차단도 반영한다.
create function private.used_switch_candidates(viewer uuid, specific_item uuid default null)
returns table(id uuid, title text, category text, price integer, photo text, reason_code text, source_url text, created_at timestamptz)
language plpgsql stable set search_path = '' as $$
begin
  return query
    with ages as (
      select (extract(year from age(date_trunc('month', now() at time zone 'Asia/Seoul'), c.birth_month)) * 12 +
              extract(month from age(date_trunc('month', now() at time zone 'Asia/Seoul'), c.birth_month)))::int as months
      from public.children c where c.parent_id = viewer
    )
    select u.id, u.title, u.category, u.price, u.image_paths[1],
      case when match.age_ok then 'manufacturer_age' when s.category is not null then 'preferred_category' else 'unowned_category' end,
      case when match.age_ok then m.source_url end, u.created_at
    from public.used_items u
    left join private.used_switch_settings s on s.owner_id = viewer
    left join private.used_manufacturer_age m on m.category = u.category
      and m.brand_key = lower(trim(u.listing_brand)) and m.model_key = lower(trim(u.listing_model))
    cross join lateral (select exists(select 1 from ages where months >= m.min_months
      and (m.max_months is null or months <= m.max_months)) as age_ok) match
    where (specific_item is null or u.id = specific_item)
      and u.status = 'selling' and not u.is_hidden and u.seller_id <> viewer and u.category <> 'carseat'
      and not public.is_block_between(viewer, u.seller_id)
      and (s.max_price is null or u.price <= s.max_price) and (s.category is null or s.category = u.category)
      and (m.category is null or match.age_ok or not exists(select 1 from ages))
      and not exists (select 1 from public.owned_items o where o.owner_id = viewer
        and o.listing_status is distinct from 'sold' and (o.category = u.category or lower(trim(o.title)) = lower(trim(u.title))
          or (nullif(trim(o.model),'') is not null and nullif(trim(o.brand),'') is not null
            and lower(trim(o.model)) = lower(trim(u.listing_model)) and lower(trim(o.brand)) = lower(trim(u.listing_brand)))))
      and not exists (select 1 from private.used_hidden_suggestions h where h.owner_id = viewer and h.item_id = u.id)
    order by match.age_ok desc, u.created_at desc, u.id limit 12;
end;
$$;
revoke all on function private.used_switch_candidates(uuid,uuid) from public, anon, authenticated;

create function private.used_model_prices(viewer uuid, owned uuid)
returns jsonb language plpgsql stable set search_path = '' as $$
declare result jsonb;
begin
  with comparable as (
    select u.id, u.status, u.price, u.created_at, u.sold_at
    from public.owned_items o join public.used_items u on u.category = o.category
      and lower(trim(u.listing_brand)) = lower(trim(o.brand)) and lower(trim(u.listing_model)) = lower(trim(o.model))
    where o.id = owned and o.owner_id = viewer and o.category <> 'carseat'
      and nullif(trim(o.brand),'') is not null and nullif(trim(o.model),'') is not null
      and u.status in ('selling','sold') and not u.is_hidden and not public.is_block_between(viewer, u.seller_id)
  ), samples(kind, amount) as (
    select 'asking', c.price from comparable c where c.status = 'selling' and c.created_at >= now() - interval '90 days'
    union all
    select 'closed', p.amount from comparable c join private.used_trade_prices p on p.item_id = c.id
    where c.status = 'sold' and c.sold_at >= now() - interval '90 days' and p.amount is not null and p.confirmed_at is not null
  ), stats as (
    select kind, count(*) as n, min(amount) as low, max(amount) as high,
      round(percentile_cont(0.5) within group(order by amount)::numeric)::integer as median
    from samples group by kind
  )
  select jsonb_object_agg(kind, jsonb_build_object('count', n,'low', low,'high', high,'median', median))
    into result from stats where n >= 5;
  return coalesce(result, '{}'::jsonb);
end;
$$;
revoke all on function private.used_model_prices(uuid,uuid) from public, anon, authenticated;

create function public.get_owned_price_insight(p_owned_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('date',(now() at time zone 'Asia/Seoul')::date,'prices',private.used_model_prices(auth.uid(),p_owned_id))
  where exists(select 1 from public.owned_items o where o.id = p_owned_id and o.owner_id = auth.uid());
$$;
revoke all on function public.get_owned_price_insight(uuid) from public, anon;
grant execute on function public.get_owned_price_insight(uuid) to authenticated;

create or replace function public.get_owned_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  with inventory as materialized (
    select o.*, private.owned_review_due(o) as review_due from public.owned_items o
    where o.owner_id = (select auth.uid()) and o.listing_status is distinct from 'sold'
  ), models as (
    select min(id::text)::uuid as example_id, count(*) as quantity from inventory
    where category <> 'carseat' and nullif(trim(brand),'') is not null and nullif(trim(model),'') is not null
    group by category, lower(trim(brand)), lower(trim(model))
  ), prices as materialized (
    select quantity, (private.used_model_prices((select auth.uid()),example_id)#>>'{closed,median}')::integer as median from models
  ), recovery as (
    select coalesce(sum(quantity),0) as quantity,sum(quantity * median) as total from prices where median is not null
  )
  select jsonb_build_object('ownedCount',count(*),'checkCount',count(*) filter (where i.review_due),
    'purchaseTotal',coalesce(sum(i.purchase_price),0),'purchaseCount',count(i.purchase_price),
    'recoveryCount',(select quantity from recovery),'recoveryTotal',(select total from recovery))
  from inventory i;
$$;

create function public.get_used_insights(p_owned_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  plan private.used_switch_plans;
  settings private.used_switch_settings;
  source public.owned_items;
  prompt public.owned_items;
  sources jsonb;
  candidates jsonb;
  plan_candidate jsonb;
  month_start timestamptz := date_trunc('month',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul';
  today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if viewer is null then raise exception '로그인이 필요해요'; end if;
  select * into plan from private.used_switch_plans where owner_id = viewer and ended_at is null;
  select * into settings from private.used_switch_settings where owner_id = viewer;
  if settings.reminders then
    if settings.last_prompt_at is null or settings.last_prompt_at <= now() - interval '7 days' then
      select o.* into prompt from public.owned_items o
      where o.owner_id = viewer and private.owned_review_due(o)
      order by o.checked_at nulls first, o.created_at, o.id limit 1;
      if prompt.id is not null then
        update private.used_switch_settings set last_prompt_at = now(), prompt_id = prompt.id
        where owner_id = viewer and reminders and (last_prompt_at is null or last_prompt_at <= now() - interval '7 days');
      end if;
    end if;
    select o.* into prompt from public.owned_items o join private.used_switch_settings s on s.prompt_id = o.id
    where s.owner_id = viewer and o.owner_id = viewer and s.reminders and (s.last_prompt_at at time zone 'Asia/Seoul')::date = today
      and private.owned_review_due(o);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'title',o.title) order by o.created_at desc,o.id),'[]'::jsonb)
  into sources from public.owned_items o where o.owner_id = viewer and o.usage_status = 'not_in_use' and o.category <> 'carseat'
    and o.listing_status is null;
  select * into source from public.owned_items o where o.owner_id = viewer and o.usage_status = 'not_in_use'
    and o.category <> 'carseat' and (o.listing_status is null or (o.id = plan.owned_id and o.listing_status in ('selling','reserved')))
    and (plan.id is null or o.id = plan.owned_id)
  order by (o.id = coalesce(plan.owned_id,p_owned_id)) desc nulls last, o.created_at desc, o.id limit 1;
  select coalesce(jsonb_agg(to_jsonb(c) order by (c.reason_code = 'manufacturer_age') desc, c.created_at desc,c.id),'[]'::jsonb)
    into candidates from private.used_switch_candidates(viewer) c;
  if plan.id is not null then
    select to_jsonb(c) into plan_candidate from private.used_switch_candidates(viewer,plan.item_id) c;
  end if;
  return jsonb_build_object(
    'date',today,'settings',jsonb_build_object('maxPrice',settings.max_price,'category',settings.category,'reminders',coalesce(settings.reminders,false)),
    'prompt',case when prompt.id is not null then jsonb_build_object('id',prompt.id,'title',prompt.title) end,
    'sources',sources,'source',case when source.id is not null then jsonb_build_object('id',source.id,'title',source.title,
      'brand',source.brand,'model',source.model,'listingStatus',source.listing_status,'prices',private.used_model_prices(viewer,source.id)) end,
    'candidates',candidates,
    'plan',case when plan.id is not null then jsonb_build_object('id',plan.id,'ownedId',plan.owned_id,'candidate',plan_candidate,
      'purchaseCompleted',plan.purchase_completed_at is not null,'saleCompleted',plan.sale_completed_at is not null) end,
    'month',jsonb_build_object(
      'owned',(select count(*) from public.owned_items where owner_id = viewer and created_at >= month_start),
      'sold',(select count(*) from public.used_items where seller_id = viewer and status = 'sold' and sold_at >= month_start),
      'bought',(select count(*) from public.used_items where buyer_id = viewer and status = 'sold' and sold_at >= month_start),
      'plans',(select count(*) from private.used_switch_plans where owner_id = viewer and created_at >= month_start)));
end;
$$;
revoke all on function public.get_used_insights(uuid) from public, anon;
grant execute on function public.get_used_insights(uuid) to authenticated;

create function public.change_used_insights(p_action text, p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  viewer uuid := auth.uid();
  item uuid := (p_data->>'item')::uuid;
  owned uuid := (p_data->>'owned')::uuid;
  reason text;
begin
  if viewer is null then raise exception '로그인이 필요해요'; end if;
  if p_action = 'preferences' then
    insert into private.used_switch_settings(owner_id,max_price,category) values(viewer,(p_data->>'maxPrice')::integer,p_data->>'category')
    on conflict(owner_id) do update set max_price = excluded.max_price, category = excluded.category;
  elsif p_action = 'reminders' then
    insert into private.used_switch_settings(owner_id,reminders) values(viewer,(p_data->>'enabled')::boolean)
    on conflict(owner_id) do update set reminders = excluded.reminders;
  elsif p_action = 'hide' or p_action = 'plan' then
    perform 1 from public.used_items where id = item for share;
    select c.reason_code into reason from private.used_switch_candidates(viewer,item) c where c.id = item;
    if reason is null then raise exception '이 매물은 추천 조건이 바뀌었어요'; end if;
    if p_action = 'hide' then
      insert into private.used_hidden_suggestions(owner_id,item_id,reason_code) values(viewer,item,reason) on conflict do nothing;
      update private.used_switch_plans set ended_at = now() where owner_id = viewer and item_id = item and ended_at is null;
    else
      perform 1 from public.owned_items o where o.id = owned and o.owner_id = viewer and o.usage_status = 'not_in_use'
        and o.listing_status is null and o.category <> 'carseat' for share;
      if not found then raise exception '보관함에서 판매할 용품의 사용 여부를 확인해 주세요'; end if;
      insert into private.used_switch_plans(owner_id,owned_id,item_id,reason_code) values(viewer,owned,item,reason)
        on conflict(owner_id) where ended_at is null do nothing;
      if not exists(select 1 from private.used_switch_plans where owner_id = viewer and owned_id = owned and item_id = item and ended_at is null)
        then raise exception '진행 중인 교체 계획을 먼저 닫아 주세요'; end if;
    end if;
  elsif p_action = 'end_plan' then
    update private.used_switch_plans set ended_at = now() where owner_id = viewer and id = (p_data->>'plan')::uuid and ended_at is null;
  elsif p_action in ('in_use','not_in_use','snooze') then
    perform public.review_owned_item(owned,case when p_action = 'snooze' then 'later' else p_action end);
    update private.used_switch_settings set prompt_id = null where owner_id = viewer and prompt_id = owned;
  else raise exception '잘못된 요청이에요';
  end if;
  return public.get_used_insights(coalesce(owned,(p_data->>'selectedOwned')::uuid));
end;
$$;
revoke all on function public.change_used_insights(text,jsonb) from public, anon;
grant execute on function public.change_used_insights(text,jsonb) to authenticated;
