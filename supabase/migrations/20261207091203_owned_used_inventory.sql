-- 보관함의 구매 정보와 사진은 회원 본인만 볼 수 있다.
create table public.owned_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 60),
  brand text check (length(brand) between 1 and 80),
  model text check (length(model) between 1 and 80),
  category text not null check (category in ('stroller','carseat','carrier','toy','clothes','feeding','book','etc')),
  purchased_on date,
  purchase_price integer check (purchase_price between 0 and 100000000),
  purchase_price_edited boolean not null default false,
  usage_status text not null default 'unknown' check (usage_status in ('unknown','in_use','not_in_use')),
  notifications_enabled boolean not null default false,
  checked_at timestamptz,
  snoozed_until timestamptz,
  -- 판매글 삭제 후에도 판매 완료 및 구매 이력을 유지한다.
  listing_id uuid,
  listing_status text check (listing_status in ('selling','reserved','sold')),
  source_purchase_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, source_purchase_id)
);
create index owned_items_owner_created_idx on public.owned_items (owner_id, created_at desc, id desc);
create trigger owned_items_touch before update on public.owned_items
  for each row execute function public.set_updated_at();
alter table public.owned_items enable row level security;
revoke all on public.owned_items from public, anon, authenticated;
grant select on public.owned_items to authenticated;
create policy "내 보관함 보기" on public.owned_items for select to authenticated
  using (owner_id = (select auth.uid()));

-- 목록에서 원본 사진을 읽지 않는다. 회원/상품 삭제와 사진 삭제가 한 트랜잭션이다.
create schema if not exists private;
create table private.owned_item_photos (
  item_id uuid primary key references public.owned_items(id) on delete cascade,
  jpeg bytea check (octet_length(jpeg) between 4 and 2097152 and
    substring(jpeg from 1 for 3) = decode('ffd8ff','hex') and
    substring(jpeg from octet_length(jpeg)-1 for 2) = decode('ffd9','hex')),
  thumbnail bytea check (octet_length(thumbnail) between 4 and 65536 and
    substring(thumbnail from 1 for 3) = decode('ffd8ff','hex') and
    substring(thumbnail from octet_length(thumbnail)-1 for 2) = decode('ffd9','hex')),
  source_image_path text,
  check (num_nonnulls(jpeg, source_image_path) = 1)
);
alter table private.owned_item_photos enable row level security;
revoke all on private.owned_item_photos from public, anon, authenticated;

-- 판매자가 최종 공개 양식에서 확인한 값만 구매자의 보관함으로 가져온다.
alter table public.used_items
  add column owned_item_id uuid unique references public.owned_items(id) on delete set null,
  add column listing_brand text check (length(trim(listing_brand)) between 1 and 80),
  add column listing_model text check (length(trim(listing_model)) between 1 and 80);
grant insert (owned_item_id, listing_brand, listing_model) on public.used_items to authenticated;

create function private.sync_owned_listing()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.owned_items set listing_id = null,
      listing_status = case when old.status = 'sold' then 'sold' end
    where id = old.owned_item_id and listing_id = old.id;
    return old;
  end if;
  if new.owned_item_id is null then return new; end if;
  if tg_op = 'INSERT' then
    update public.owned_items set listing_id = new.id, listing_status = new.status
    where id = new.owned_item_id and owner_id = new.seller_id and listing_status is null;
    if not found then raise exception '판매 등록할 수 있는 내 상품을 선택해 주세요.'; end if;
  else
    update public.owned_items set listing_status = new.status
    where id = new.owned_item_id and owner_id = new.seller_id and listing_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function private.sync_owned_listing() from public, anon, authenticated;
create trigger used_items_sync_owned_listing after insert or update of status or delete on public.used_items
  for each row execute function private.sync_owned_listing();

-- 저장 요청의 id를 재사용하면 응답 유실 후 재시도해도 중복 상품을 만들지 않는다.
create function public.save_owned_item(
  p_id uuid, p_owner uuid, p_create boolean, p_fields jsonb, p_replace_photo boolean,
  p_photo_base64 text default null, p_thumbnail_base64 text default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  item public.owned_items%rowtype;
begin
  if member_id is null or p_owner is distinct from member_id or p_id is null or p_create is null then
    raise exception '로그인 정보를 확인해 주세요.';
  end if;
  item.title := btrim(p_fields->>'title');
  item.brand := nullif(btrim(p_fields->>'brand'), '');
  item.model := nullif(btrim(p_fields->>'model'), '');
  item.category := p_fields->>'category';
  item.purchased_on := (p_fields->>'purchased_on')::date;
  item.purchase_price := (p_fields->>'purchase_price')::integer;
  item.usage_status := p_fields->>'usage_status';
  item.notifications_enabled := (p_fields->>'notifications_enabled')::boolean;
  if item.purchased_on > (now() at time zone 'Asia/Seoul')::date then
    raise exception '구매일을 다시 확인해 주세요.';
  end if;
  if p_create then
    insert into public.owned_items (
      id, owner_id, title, brand, model, category, purchased_on, purchase_price,
      usage_status, notifications_enabled, checked_at
    ) values (
      p_id, member_id, item.title, item.brand, item.model, item.category, item.purchased_on,
      item.purchase_price, item.usage_status, item.notifications_enabled,
      case when item.usage_status <> 'unknown' then now() end
    ) on conflict (id) do nothing;
    if not found then
      if exists (select from public.owned_items where id = p_id and owner_id = member_id) then return p_id; end if;
      raise exception '보관함에 상품을 저장할 수 없어요.';
    end if;
  else
    update public.owned_items as o set title = item.title, brand = item.brand, model = item.model,
      category = item.category, purchased_on = item.purchased_on, purchase_price = item.purchase_price,
      purchase_price_edited = o.purchase_price_edited or
        (o.source_purchase_id is not null and o.purchase_price is distinct from item.purchase_price),
      usage_status = item.usage_status, notifications_enabled = item.notifications_enabled,
      checked_at = case when o.usage_status = item.usage_status then o.checked_at
                        when item.usage_status <> 'unknown' then now() end,
      snoozed_until = case when o.usage_status = item.usage_status then o.snoozed_until end
    where o.id = p_id and o.owner_id = member_id;
    if not found then raise exception '보관함에서 상품을 찾을 수 없어요.'; end if;
  end if;
  if p_replace_photo then
    if p_photo_base64 is null then
      delete from private.owned_item_photos where item_id = p_id;
    else
      if octet_length(p_photo_base64) > 2796204 then raise exception '사진은 2MB까지 저장할 수 있어요.'; end if;
      if octet_length(p_thumbnail_base64) > 87384 then raise exception '목록 사진의 크기를 줄여주세요.'; end if;
      insert into private.owned_item_photos (item_id, jpeg, thumbnail)
        values (p_id, decode(p_photo_base64, 'base64'), decode(p_thumbnail_base64, 'base64'))
      on conflict (item_id) do update set jpeg = excluded.jpeg, thumbnail = excluded.thumbnail, source_image_path = null;
    end if;
  end if;
  return p_id;
end;
$$;

create function public.get_owned_photo(p_id uuid, p_thumbnail boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when p_thumbnail and ph.thumbnail is not null then jsonb_build_object('base64',replace(encode(ph.thumbnail,'base64'),chr(10),''))
              when not p_thumbnail and ph.jpeg is not null then jsonb_build_object('base64',replace(encode(ph.jpeg,'base64'),chr(10),''))
              when u.id is not null then jsonb_build_object('path',ph.source_image_path) end
  from public.owned_items o join private.owned_item_photos ph on ph.item_id = o.id
  left join public.used_items u on u.id = o.source_purchase_id and u.buyer_id = o.owner_id
     and u.status = 'sold' and not u.is_hidden and ph.source_image_path = any(u.image_paths)
     and not public.is_block_between(u.seller_id, o.owner_id)
  where o.id = p_id and o.owner_id = (select auth.uid());
$$;

create function public.delete_owned_item(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.owned_items where id = p_id and owner_id = (select auth.uid())
    and (listing_status is null or listing_status = 'sold');
  if not found then raise exception '판매 중인 상품은 판매글을 먼저 내려주세요. 삭제할 상품을 확인해 주세요.'; end if;
end;
$$;

create function public.review_owned_item(p_id uuid, p_answer text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_answer is null or p_answer not in ('later','in_use','not_in_use') then raise exception '사용 여부를 선택해 주세요.'; end if;
  update public.owned_items set
    snoozed_until = case when p_answer = 'later' then now() + interval '7 days' end,
    checked_at = case when p_answer = 'later' then checked_at else now() end,
    usage_status = case when p_answer = 'later' then usage_status else p_answer end
  where id = p_id and owner_id = (select auth.uid()) and listing_status is null;
  if not found then raise exception '사용 여부를 확인할 상품을 찾을 수 없어요.'; end if;
end;
$$;

-- 실제 거래가 기능을 적용하면 구매자가 확인한 금액을 사용한다. 기존 매물은 금액 미입력이다.
create function private.confirmed_owned_purchase_price(p_listing_id uuid, p_buyer_id uuid)
returns integer language sql stable set search_path = '' as $$ select null::integer $$;
revoke all on function private.confirmed_owned_purchase_price(uuid,uuid) from public, anon, authenticated;

create function public.import_owned_purchase(p_listing_id uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  acquired public.used_items%rowtype;
  result_id uuid;
begin
  if member_id is null then raise exception '먼저 로그인해 주세요.'; end if;
  select id into result_id from public.owned_items where owner_id = member_id and source_purchase_id = p_listing_id;
  if found then return result_id; end if;
  select * into acquired from public.used_items u where u.id = p_listing_id and u.buyer_id = member_id
    and u.seller_id <> member_id and u.status = 'sold' and u.sold_at is not null and not u.is_hidden
    and not public.is_block_between(u.seller_id, member_id) for share;
  if not found then raise exception '내가 구매한 거래 완료 상품을 선택해 주세요.'; end if;
  insert into public.owned_items (owner_id, title, brand, model, category, purchased_on, purchase_price, source_purchase_id)
    values (member_id, acquired.title, btrim(acquired.listing_brand), btrim(acquired.listing_model),
            acquired.category, (acquired.sold_at at time zone 'Asia/Seoul')::date,
            private.confirmed_owned_purchase_price(acquired.id,member_id), acquired.id)
    on conflict (owner_id, source_purchase_id) do nothing returning id into result_id;
  if result_id is null then
    select id into strict result_id from public.owned_items where owner_id = member_id and source_purchase_id = p_listing_id;
  elsif acquired.image_paths[1] is not null then
    insert into private.owned_item_photos (item_id,source_image_path) values (result_id,acquired.image_paths[1]);
  end if;
  return result_id;
end;
$$;

-- 목록 필터와 요약에서 확인 대상의 기준 및 시간대를 동일하게 적용한다.
create function private.owned_review_due(o public.owned_items) returns boolean
language sql stable set search_path = '' as $$
  select o.listing_status is null and o.notifications_enabled and o.usage_status <> 'not_in_use'
     and (o.snoozed_until is null or o.snoozed_until <= now())
     and (o.checked_at is null or o.checked_at <= now() - interval '30 days');
$$;
revoke all on function private.owned_review_due(public.owned_items) from public, anon, authenticated;
create function public.list_owned_items(p_offset integer, p_limit integer, p_filter text)
returns setof public.owned_items language sql stable security definer set search_path = '' as $$
  select o.* from public.owned_items o where o.owner_id = (select auth.uid())
  and case p_filter when 'all' then true when 'in_use' then o.listing_status is null and o.usage_status = 'in_use'
    when 'not_in_use' then o.listing_status is null and o.usage_status = 'not_in_use'
    when 'listed' then o.listing_status in ('selling','reserved') when 'sold' then o.listing_status = 'sold'
    when 'check' then private.owned_review_due(o) else false end
  order by o.created_at desc, o.id desc limit least(greatest(p_limit,1),100) offset greatest(p_offset,0);
$$;
create function public.get_owned_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('ownedCount',count(*),'checkCount',count(*) filter (where private.owned_review_due(o)),
    'purchaseTotal',coalesce(sum(o.purchase_price),0),'purchaseCount',count(o.purchase_price),
    'recoveryCount',0,'recoveryTotal',null)
  from public.owned_items o where o.owner_id = (select auth.uid()) and o.listing_status is distinct from 'sold';
$$;

revoke all on function public.save_owned_item(uuid,uuid,boolean,jsonb,boolean,text,text), public.get_owned_photo(uuid,boolean),
  public.delete_owned_item(uuid), public.review_owned_item(uuid,text), public.import_owned_purchase(uuid),
  public.list_owned_items(integer,integer,text), public.get_owned_summary() from public, anon;
grant execute on function public.save_owned_item(uuid,uuid,boolean,jsonb,boolean,text,text), public.get_owned_photo(uuid,boolean),
  public.delete_owned_item(uuid), public.review_owned_item(uuid,text), public.import_owned_purchase(uuid),
  public.list_owned_items(integer,integer,text), public.get_owned_summary() to authenticated;
