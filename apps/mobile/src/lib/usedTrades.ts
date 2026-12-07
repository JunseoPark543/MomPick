import { supabase } from '@/lib/supabase';
import type { UsedStatus } from '@/lib/used';

export const TRADE_PAGE_SIZE = 20;
export type Trade = {
  id: string; title: string; seller_id: string; buyer_id: string | null; status: UsedStatus;
  price: number; sold_at: string | null; finalPrice: { amount: number; confirmed_at: string | null } | null;
};

export async function listMyTrades(member: string, side: 'sell' | 'buy', offset: number) {
  const { data, error } = await supabase.from('used_items')
    .select('id,title,seller_id,buyer_id,status,price,sold_at')
    .eq(side === 'sell' ? 'seller_id' : 'buyer_id', member)
    .order('created_at', { ascending: false }).order('id').range(offset, offset + TRADE_PAGE_SIZE);
  if (error) throw error;
  const rows = (data ?? []).slice(0, TRADE_PAGE_SIZE);
  const ids = rows.filter(item => item.status === 'sold').map(item => item.id);
  const prices = ids.length ? await supabase.rpc('get_my_used_trade_prices', { p_item_ids: ids }) : null;
  if (prices?.error) throw prices.error;
  const result: Trade[] = rows.map(item => ({ ...item, status: item.status as UsedStatus,
    finalPrice: prices?.data?.find(record => record.item_id === item.id) ?? null }));
  return { rows: result, hasMore: (data?.length ?? 0) > TRADE_PAGE_SIZE };
}

export async function setTradePrice(id: string, amount: number, buyer: boolean) {
  const { error } = await supabase.rpc(buyer ? 'confirm_used_trade_price' : 'propose_used_trade_price',
    { p_item_id: id, p_amount: amount });
  if (error) throw error;
}
