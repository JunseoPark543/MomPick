import type { UsedCategory } from './used';
import { getOwnedItem, getOwnedPhoto, type OwnedItem } from './ownedItems';

export type UsedListingDraft = {
  photoUri: string;
  title: string;
  category: UsedCategory;
  brand: string;
  model: string;
  appearance?: string;
  ownedItemId?: string;
  startedAt?: number;
};

export async function buildOwnedListingDraft(item: OwnedItem): Promise<UsedListingDraft> {
  const current = await getOwnedItem(item.id);
  if (current.owner_id !== item.owner_id || current.listing_status || current.listing_id) {
    throw new Error('보관함에서 상품의 현재 판매 상태를 확인해 주세요.');
  }
  return {
    ownedItemId: current.id, title: current.title, category: current.category,
    brand: current.brand ?? '', model: current.model ?? '', photoUri: await getOwnedPhoto(current.id) ?? '',
  };
}

// 구매 정보와 비공개 사진을 주소나 브라우저 저장소에 남기지 않는다.
const TRANSFER_TIMEOUT = 60_000;
let pending: {
  ownerId: string;
  token: string;
  draft: UsedListingDraft;
  expiresAt: number;
  timer: ReturnType<typeof setTimeout>;
} | null = null;

export function clearUsedListingDraft(token?: string) {
  if (!pending || (token !== undefined && pending.token !== token)) return;
  clearTimeout(pending.timer);
  pending = null;
}

export function prepareUsedListingDraft(ownerId: string, draft: UsedListingDraft): string {
  clearUsedListingDraft();
  const token = crypto.getRandomValues(new Uint32Array(4)).join('-');
  pending = {
    ownerId, token, draft, expiresAt: Date.now() + TRANSFER_TIMEOUT,
    timer: setTimeout(() => clearUsedListingDraft(token), TRANSFER_TIMEOUT),
  };
  return token;
}

export function readUsedListingDraft(ownerId: string | undefined, token: string | undefined) {
  if (!pending || pending.ownerId !== ownerId || pending.token !== token || pending.expiresAt <= Date.now()) return null;
  return pending.draft;
}
