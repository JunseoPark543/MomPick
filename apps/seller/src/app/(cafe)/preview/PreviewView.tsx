"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import CafePreview from "@/components/CafePreview";
import { ErrorText, Loading } from "@/components/ui";
import { useCafe } from "@/lib/cafe";
import { signedPhotoUrls } from "@/lib/photos";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";

type Loaded = { place: { sigungu: string; dong: string } | null; photoUrls: Record<string, string> };

// 미리보기: 공개되면 부모에게 보일 상세 화면
export default function PreviewView() {
  const router = useRouter();
  const { cafe } = useCafe();

  useEffect(() => {
    if (!cafe) router.replace("/my");
  }, [cafe, router]);

  const { data, error } = useLoad<Loaded | null>(async () => {
    if (!cafe) return null;
    const [placeRes, photoUrls] = await Promise.all([
      cafe.neighborhood_code
        ? supabase().from("neighborhoods").select("sigungu, dong").eq("code", cafe.neighborhood_code).maybeSingle()
        : Promise.resolve({ data: null }),
      signedPhotoUrls(cafe.photos),
    ]);
    return { place: placeRes.data, photoUrls };
  }, [cafe?.updated_at]);

  if (!cafe) return <Loading />;

  return (
    <>
      <div className="mb-4">
        <p className="text-sm font-semibold text-brand">미리보기</p>
        <h1 className="mt-1 text-2xl font-bold">부모에게 이렇게 보여요</h1>
        <p className="mt-1 text-[15px] text-muted">
          맘픽 앱의 키즈카페 상세 화면이에요. 비어 있는 선택 항목은 보이지 않아요. 안전 정보는 운영팀이 서류를 확인한 뒤 바뀌어요.
        </p>
      </div>
      <ErrorText>{error}</ErrorText>
      {data ? <CafePreview cafe={cafe} place={data.place} photoUrls={data.photoUrls} /> : <Loading />}
    </>
  );
}
