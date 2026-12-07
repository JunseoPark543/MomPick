import { FunctionsHttpError } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { supabase } from '@/lib/supabase';
import { USED_CATEGORIES, type UsedCategory } from '@/lib/used';

export type ProductFields = {
  title: string;
  brand: string;
  model: string;
  category: UsedCategory | null;
  appearance?: string;
};

const MAX_JPEG_BYTES = 2 * 1024 * 1024;

// 사진을 기기 안에서 다시 인코딩해 촬영 정보 없이 JPEG 픽셀만 전달한다.
export async function prepareProductPhoto(uri: string, size: 'full' | 'thumbnail' = 'full'): Promise<string> {
  const maxSide = size === 'thumbnail' ? 160 : 1280;
  const maxBytes = size === 'thumbnail' ? 64 * 1024 : MAX_JPEG_BYTES;
  const context = ImageManipulator.manipulate(uri, { maxWidth: maxSide, maxHeight: maxSide });
  try {
    const image = await context.renderAsync();
    try {
      const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
      if (saved.uri.startsWith('blob:')) URL.revokeObjectURL(saved.uri);
      if (!saved.base64 || saved.base64.length > 4 * Math.ceil(maxBytes / 3)) {
        throw new Error('사진 크기를 줄인 후 다시 시도해 주세요.');
      }
      return saved.base64;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

// 같은 로그인 세션에서 다시 고른 사진은 짧게 재사용한다. 사진 자체는 보관하지 않는다.
const recent = new Map<string, { fields: ProductFields; until: number }>();
supabase.auth.onAuthStateChange(event => {
  if (event === 'SIGNED_OUT') recent.clear();
});

export async function analyzeProductPhoto(imageBase64: string, signal: AbortSignal): Promise<ProductFields> {
  const { data: { session } } = await supabase.auth.getSession();
  let key: string | undefined;
  if (session && globalThis.crypto?.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(imageBase64));
    key = session.user.id + ':' + Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
    const cached = recent.get(key);
    if (cached && cached.until > Date.now()) return { ...cached.fields };
  }
  signal.throwIfAborted();
  const { data, error } = await supabase.functions.invoke('analyze-used-photo', {
    body: { imageBase64 }, signal, timeout: 45000,
  });
  if (error instanceof FunctionsHttpError) {
    switch (error.context.status) {
      case 401: case 403: throw new Error('로그인 정보를 확인한 뒤 다시 시도해 주세요.');
      case 413: case 415: case 422: throw new Error('제품이 잘 보이는 다른 사진으로 다시 시도해 주세요.');
      case 429: throw new Error('오늘 사용할 수 있는 사진 분석 횟수를 모두 썼어요. 상품 정보를 직접 입력할 수 있어요.');
      case 404: case 503: throw new Error('지금은 사진 분석을 이용할 수 없어요. 상품 정보를 직접 입력할 수 있어요.');
    }
  }
  if (error || !data || typeof data.title !== 'string' ||
      !(data.brand === null || typeof data.brand === 'string') ||
      !(data.model === null || typeof data.model === 'string') ||
      !(data.category === null || USED_CATEGORIES.includes(data.category))) {
    throw new Error('사진 분석을 마치지 못했어요. 다시 시도하거나 직접 입력해 주세요.');
  }
  const fields = {
    title: data.title.slice(0, 60),
    brand: (data.brand ?? '').slice(0, 80),
    model: (data.model ?? '').slice(0, 80),
    category: data.category,
    appearance: typeof data.appearance === 'string' ? data.appearance.slice(0, 100) : '',
  };
  if (key && !signal.aborted) {
    for (const [id, entry] of recent) if (entry.until <= Date.now()) recent.delete(id);
    if (recent.size >= 8) recent.delete(recent.keys().next().value!);
    recent.set(key, { fields: { ...fields }, until: Date.now() + 10 * 60_000 });
  }
  return fields;
}
