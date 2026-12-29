"use client";

import { KIDS_CAFE_MAX_PHOTOS, KIDS_CAFE_MIN_PHOTOS, KIDS_CAFE_PHOTO_BUCKET, type KidsCafe } from "@mompick/shared";
import { useState } from "react";

import { SectionTitle } from "@/components/fields";
import { Button, ErrorText } from "@/components/ui";
import { shrinkPhoto, signedPhotoUrls } from "@/lib/photos";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";

// 5단계: 대표 사진 3~8장. 올리는 즉시 저장되고, 첫 장이 목록 카드의 대표 사진이 된다.
export default function PhotoStep({ cafe, disabled, onChanged }: { cafe: KidsCafe; disabled: boolean; onChanged: () => Promise<void> }) {
  const photos = cafe.photos;
  const { data: urls, error: urlError } = useLoad(() => signedPhotoUrls(photos), [photos.join("|")]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function savePhotos(next: string[]): Promise<boolean> {
    const { error: saveError } = await supabase().from("kids_cafes").update({ photos: next }).eq("id", cafe.id);
    if (saveError) {
      setError("사진 순서를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      return false;
    }
    await onChanged();
    return true;
  }

  async function addFiles(list: FileList | null) {
    if (!list?.length) return;
    setError("");
    const room = KIDS_CAFE_MAX_PHOTOS - photos.length;
    const files = [...list].slice(0, room);
    if (list.length > room) setError(`사진은 ${KIDS_CAFE_MAX_PHOTOS}장까지예요. 앞의 ${room}장만 올려요.`);
    setBusy(true);
    const storage = supabase().storage.from(KIDS_CAFE_PHOTO_BUCKET);
    const uploaded: string[] = [];
    for (const file of files) {
      try {
        const blob = await shrinkPhoto(file);
        const path = `${cafe.id}/${crypto.randomUUID()}.jpg`;
        const { error: upError } = await storage.upload(path, blob, { contentType: "image/jpeg" });
        if (upError) throw upError;
        uploaded.push(path);
      } catch {
        setError("올리지 못한 사진이 있어요. JPG·PNG 사진인지 확인해 주세요.");
      }
    }
    if (uploaded.length && !(await savePhotos([...photos, ...uploaded]))) await storage.remove(uploaded);
    setBusy(false);
  }

  async function removePhoto(path: string) {
    if (!window.confirm("이 사진을 지울까요?")) return;
    setBusy(true);
    setError("");
    if (await savePhotos(photos.filter((p) => p !== path))) {
      await supabase().storage.from(KIDS_CAFE_PHOTO_BUCKET).remove([path]);
    }
    setBusy(false);
  }

  async function move(from: number, to: number) {
    const next = [...photos];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setBusy(true);
    setError("");
    await savePhotos(next);
    setBusy(false);
  }

  return (
    <>
      <SectionTitle
        title="사진"
        description={`대표 사진 ${KIDS_CAFE_MIN_PHOTOS}~${KIDS_CAFE_MAX_PHOTOS}장을 올려 주세요. 놀이 공간·입구·편의시설이 잘 보이는 가로 사진이 좋아요.`}
      />
      <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-[15px] leading-6 text-amber-900">
        아이 얼굴이 알아볼 수 있게 나온 사진은 올리지 말아 주세요. 사진은 맘픽 소개에 쓰이며, 제출할 때 사진 사용 동의를 받아요.
      </p>
      <ErrorText>{urlError || error}</ErrorText>

      {photos.length ? (
        <ul className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((path, i) => (
            <li key={path} className="overflow-hidden rounded-xl border border-line bg-white">
              <div className="relative aspect-[4/3] bg-background">
                {urls?.[path] ? (
                  // 비공개 저장소의 잠깐 쓰는 주소라 Next 이미지 최적화를 쓰지 않는다
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[path]} alt={`사진 ${i + 1}`} className="h-full w-full object-cover" />
                ) : null}
                {i === 0 ? (
                  <span className="absolute left-2 top-2 rounded-md bg-brand px-2 py-0.5 text-xs font-bold text-white">대표</span>
                ) : null}
              </div>
              {!disabled ? (
                <div className="grid grid-cols-2 gap-1 p-1.5 [&>button]:whitespace-nowrap [&>button]:px-1">
                  <Button type="button" disabled={busy || i === 0} onClick={() => move(i, i - 1)} aria-label="앞으로">
                    ←
                  </Button>
                  <Button type="button" disabled={busy || i === photos.length - 1} onClick={() => move(i, i + 1)} aria-label="뒤로">
                    →
                  </Button>
                  <Button type="button" disabled={busy || i === 0} onClick={() => move(i, 0)}>
                    대표로
                  </Button>
                  <Button type="button" variant="danger" disabled={busy} onClick={() => removePhoto(path)}>
                    삭제
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 rounded-xl border border-dashed border-line bg-white px-4 py-10 text-center text-muted">아직 올린 사진이 없어요.</p>
      )}

      {!disabled && photos.length < KIDS_CAFE_MAX_PHOTOS ? (
        <label className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-brand bg-brand-soft px-4 text-[15px] font-bold text-brand ${busy ? "opacity-50" : ""}`}>
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          {busy ? "올리는 중…" : `사진 고르기 (${photos.length}/${KIDS_CAFE_MAX_PHOTOS})`}
        </label>
      ) : null}
      <p className="mt-2 text-sm text-muted">큰 사진은 올릴 때 자동으로 줄이고, 사진에 담긴 촬영 위치 같은 정보는 지워요.</p>
    </>
  );
}
