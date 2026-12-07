import type { UsedCategory } from './used';

export type UsedListingDraft = {
  photoUri: string;
  title: string;
  category: UsedCategory;
  brand: string;
  model: string;
};

// 두 화면이 전환되는 동안에만 보관한다. 새로고침하면 일반 등록 양식으로 돌아간다.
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
