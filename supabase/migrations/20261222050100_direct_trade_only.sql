-- 공개 중인 거래 수단만 허용한다. 거래가 끝난 매물의 과거 기록은 유지한다.
alter table public.used_items alter column safe_pay_available set default false;
update public.used_items set safe_pay_available=false where safe_pay_available and status <> 'sold';
alter table public.used_items
  add constraint used_direct_only check (status = 'sold' or not safe_pay_available);
-- 결제 수단과 쿠폰을 함께 검사한다. 이전 앱의 요청도 모의 거래로 기록하지 않는다.
create or replace function public.complete_used_trade(p_room_id uuid, p_method text, p_coupon_id uuid default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare room public.chat_rooms;
begin
  if p_method is distinct from 'direct' or p_coupon_id is not null then
    raise exception '현재는 수수료 없는 직거래만 가능해요.';
  end if;
  select * into room from public.chat_rooms where id=p_room_id and seller_id=auth.uid();
  if not found or public.is_block_between(room.buyer_id,room.seller_id) then
    raise exception '이 대화에서는 거래를 완료할 수 없어요.';
  end if;
  update public.used_items set status='sold', buyer_id=room.buyer_id, trade_method='direct',
      sold_at=now(), fee_amount=0, fee_coupon_id=null
  where id=room.item_id and seller_id=auth.uid() and status<>'sold' and not is_hidden;
  if not found then raise exception '거래할 수 없거나 이미 완료된 매물이에요.'; end if;
  return 0;
end;
$$;
revoke all on function public.complete_used_trade(uuid,text,uuid) from public,anon;
grant execute on function public.complete_used_trade(uuid,text,uuid) to authenticated;
