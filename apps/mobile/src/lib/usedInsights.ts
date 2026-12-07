import { supabase } from '@/lib/supabase';
import type { UsedCategory, UsedStatus } from '@/lib/used';

export type PriceStat = { count: number; low: number; high: number; median: number };
export type PriceInfo = { asking?: PriceStat; closed?: PriceStat };
export type Recommendation = {
  id: string;
  title: string;
  price: number;
  category: UsedCategory;
  photo: string | null;
  reason_code: 'manufacturer_age' | 'preferred_category' | 'unowned_category';
  source_url: string | null;
};
type OwnedChoice = { id: string; title: string };
export type UsedInsightsData = {
  date: string;
  settings: { maxPrice: number | null; category: UsedCategory | null; reminders: boolean };
  prompt: OwnedChoice | null;
  sources: OwnedChoice[];
  source: (OwnedChoice & { brand: string | null; model: string | null; listingStatus: UsedStatus | null; prices: PriceInfo }) | null;
  candidates: Recommendation[];
  plan: { id: string; ownedId: string; candidate: Recommendation | null; purchaseCompleted: boolean; saleCompleted: boolean } | null;
  month: { owned: number; sold: number; bought: number; plans: number };
};
export type InsightChange =
  | { action: 'preferences'; maxPrice: number | null; category: UsedCategory | null }
  | { action: 'reminders'; enabled: boolean }
  | { action: 'hide'; item: string }
  | { action: 'plan'; owned: string; item: string }
  | { action: 'end_plan'; plan: string }
  | { action: 'in_use' | 'not_in_use' | 'snooze'; owned: string };

export async function loadUsedInsights(owned?: string): Promise<UsedInsightsData> {
  const { data, error } = await supabase.rpc('get_used_insights', owned ? { p_owned_id: owned } : {});
  if (error || !data) throw new Error('추천을 불러오지 못했어요.');
  return data as unknown as UsedInsightsData;
}

export async function changeUsedInsights({ action, ...payload }: InsightChange, selectedOwned?: string): Promise<UsedInsightsData> {
  const { data, error } = await supabase.rpc('change_used_insights', { p_action: action, p_data: { ...payload, selectedOwned } });
  if (error || !data) throw new Error(error?.code === 'P0001' ? error.message : '변경을 저장하지 못했어요.');
  return data as unknown as UsedInsightsData;
}

export async function loadOwnedPrices(ownedId: string): Promise<{ date: string; prices: PriceInfo }> {
  const { data, error } = await supabase.rpc('get_owned_price_insight', { p_owned_id: ownedId });
  if (error || !data) throw new Error('가격 정보를 불러오지 못했어요.');
  return data as unknown as { date: string; prices: PriceInfo };
}
