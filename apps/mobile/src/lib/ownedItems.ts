import type { Database } from '@mompick/shared';

import { supabase } from '@/lib/supabase';
import { usedImageUrl, type UsedCategory, type UsedStatus } from '@/lib/used';
import { prepareProductPhoto } from '@/lib/usedPhotoAnalysis';

export type OwnedUsage = 'unknown' | 'in_use' | 'not_in_use';
export type OwnedFilter = 'all' | 'in_use' | 'not_in_use' | 'listed' | 'sold' | 'check';
export type OwnedItem = Database['public']['Tables']['owned_items']['Row'] & {
  category: UsedCategory;
  usage_status: OwnedUsage;
  listing_status: UsedStatus | null;
};

export type OwnedItemInput = {
  title: string;
  brand?: string | null;
  model?: string | null;
  category: UsedCategory;
  purchased_on?: string | null;
  purchase_price?: number | null;
  usage_status: OwnedUsage;
  notifications_enabled: boolean;
};

export function newOwnedItemId(): string {
  // 휴대폰에서 HTTP 개발 주소로 접속하면 randomUUID()를 제공하지 않는 브라우저가 있다.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export async function listOwnedItems(offset = 0, limit = 20, filter: OwnedFilter = 'all'): Promise<OwnedItem[]> {
  const { data, error } = await supabase.rpc('list_owned_items', { p_offset: offset, p_limit: limit, p_filter: filter });
  if (error) throw error;
  return (data ?? []) as OwnedItem[];
}

export async function getOwnedItem(id: string): Promise<OwnedItem> {
  const { data, error } = await supabase.from('owned_items').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('내 보관함에서 상품을 찾을 수 없어요.');
  return data as OwnedItem;
}

async function readPhoto(id: string, thumbnail: boolean): Promise<string | null> {
  const { data, error } = await supabase.rpc('get_owned_photo', { p_id: id, p_thumbnail: thumbnail });
  if (error) throw error;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (typeof data.base64 === 'string') return 'data:image/jpeg;base64,' + data.base64;
  return typeof data.path === 'string' ? usedImageUrl(data.path) : null;
}

export function getOwnedPhoto(id: string) {
  return readPhoto(id, false);
}

export function getOwnedThumbnail(id: string) {
  return readPhoto(id, true);
}

async function saveItem(id: string, input: OwnedItemInput, create: boolean, photoUri?: string | null) {
  const { data: { session }, error: authError } = await supabase.auth.getSession();
  if (authError || !session) throw new Error('먼저 로그인해 주세요.');
  const photo = photoUri ? await prepareProductPhoto(photoUri) : undefined;
  const thumbnail = photoUri ? await prepareProductPhoto('data:image/jpeg;base64,' + photo, 'thumbnail') : undefined;
  const { data, error } = await supabase.rpc('save_owned_item', {
    p_id: id, p_owner: session.user.id, p_create: create, p_fields: input,
    p_replace_photo: photoUri !== undefined, p_photo_base64: photo, p_thumbnail_base64: thumbnail,
  });
  if (error) throw error;
  if (!data) throw new Error('상품 저장 결과를 확인할 수 없어요.');
  return data;
}

export function createOwnedItem(input: OwnedItemInput, photoUri?: string | null, requestId = newOwnedItemId()): Promise<string> {
  return saveItem(requestId, input, true, photoUri);
}

export async function updateOwnedItem(id: string, input: OwnedItemInput, photoUri?: string | null): Promise<void> {
  await saveItem(id, input, false, photoUri);
}

export async function deleteOwnedItem(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_owned_item', { p_id: id });
  if (error) throw error;
}

export async function reviewOwnedItem(id: string, answer: 'in_use' | 'not_in_use' | 'later'): Promise<void> {
  const { error } = await supabase.rpc('review_owned_item', { p_id: id, p_answer: answer });
  if (error) throw error;
}

export async function importOwnedPurchase(listingId: string): Promise<string> {
  const { data, error } = await supabase.rpc('import_owned_purchase', { p_listing_id: listingId });
  if (error) throw error;
  if (!data) throw new Error('구매 상품을 보관함에 추가할 수 없어요.');
  return data;
}

export type OwnedSummary = {
  ownedCount: number;
  checkCount: number;
  purchaseTotal: number;
  purchaseCount: number;
  recoveryTotal: number | null;
  recoveryCount: number;
};

export async function getOwnedSummary(): Promise<OwnedSummary> {
  const { data, error } = await supabase.rpc('get_owned_summary');
  if (error) throw error;
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      typeof data.ownedCount !== 'number' || typeof data.checkCount !== 'number' ||
      typeof data.purchaseTotal !== 'number' || typeof data.purchaseCount !== 'number' ||
      typeof data.recoveryCount !== 'number' || !(data.recoveryTotal === null || typeof data.recoveryTotal === 'number')) {
    throw new Error('보관함 요약을 불러올 수 없어요.');
  }
  return {
    ownedCount: data.ownedCount, checkCount: data.checkCount, purchaseTotal: data.purchaseTotal,
    purchaseCount: data.purchaseCount, recoveryTotal: data.recoveryTotal, recoveryCount: data.recoveryCount,
  };
}
