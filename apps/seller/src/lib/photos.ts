import { KIDS_CAFE_PHOTO_BUCKET } from "@mompick/shared";

import { supabase } from "@/lib/supabase";

const MAX_SIDE = 1600;

// 휴대폰 원본 사진을 긴 변 1600px JPEG 로 줄인다. 다시 그리면서 촬영 위치 같은 사진 속 정보도 빠진다.
export async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("사진을 읽지 못했어요.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("사진을 읽지 못했어요."))), "image/jpeg", 0.85),
  );
}

// 사진은 비공개 저장소라 잠깐 쓰는 주소(1시간)를 받아 보여 준다
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase().storage.from(KIDS_CAFE_PHOTO_BUCKET).createSignedUrls(paths, 3600);
  if (error) throw new Error("사진을 불러오지 못했어요.");
  const urls: Record<string, string> = {};
  for (const item of data) if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
  return urls;
}
