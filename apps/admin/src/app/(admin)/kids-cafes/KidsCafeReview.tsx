"use client";

import {
  KIDS_CAFE_DOCUMENT_BUCKET,
  KIDS_CAFE_PHOTO_BUCKET,
  KIDS_CAFE_STAGE_LABELS,
  label,
  SELLER_STATUS_LABELS,
  seoulToday,
  type KidsCafe,
  type Tables,
} from "@mompick/shared";
import Link from "next/link";

import { Badge, ErrorText, Loading } from "@/components/ui";
import { cafeStage, STAGE_TONE, type CafeRow } from "@/lib/kidsCafe";
import { supabase } from "@/lib/supabase";
import { unwrap, useLoad } from "@/lib/useLoad";

import ApplicationCard from "./ApplicationCard";
import DocumentsCard from "./DocumentsCard";
import OpsCard from "./OpsCard";
import ReviewActions from "./ReviewActions";
import SafetyCard from "./SafetyCard";

export type ReviewCafe = KidsCafe & {
  seller: { id: string; name: string; status: string; reviewed_at: string | null } | null;
  neighborhood: { sigungu: string; dong: string } | null;
};
export type CafePrivate = Tables<"kids_cafe_private">;
export type CafeDocument = Pick<Tables<"kids_cafe_documents">, "id" | "kind" | "path" | "file_name" | "expires_on" | "checked_at" | "created_at">;

export type Review = {
  cafe: ReviewCafe;
  priv: CafePrivate | null;
  documents: CafeDocument[];
  // 비공개 저장소라 1시간짜리 주소를 받아 둔다
  documentUrls: Record<string, string>;
  photoUrls: Record<string, string>;
};

async function signedUrls(bucket: string, paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase().storage.from(bucket).createSignedUrls(paths, 3600);
  if (error) throw new Error("사진·서류 주소를 만들지 못했어요.");
  const urls: Record<string, string> = {};
  for (const item of data) if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
  return urls;
}

// 키즈카페 한 곳 검토: 진행 상황과 할 일 → 안전 정보 → 운영팀 입력 → 서류 → 신청 내용
export default function KidsCafeReview({ id }: { id: string }) {
  const { data, error, loading, reload } = useLoad<Review>(async () => {
    const sb = supabase();
    const [cafeRes, privRes, docsRes] = await Promise.all([
      sb
        .from("kids_cafes")
        .select("*, seller:sellers(id, name, status, reviewed_at), neighborhood:neighborhoods(sigungu, dong)")
        .eq("id", id)
        .maybeSingle()
        .returns<ReviewCafe | null>(),
      sb.from("kids_cafe_private").select("*").eq("cafe_id", id).maybeSingle(),
      sb.from("kids_cafe_documents").select("id, kind, path, file_name, expires_on, checked_at, created_at").eq("cafe_id", id).order("created_at"),
    ]);
    if (privRes.error) throw new Error(privRes.error.message);
    const cafe = unwrap(cafeRes);
    const documents = unwrap(docsRes);
    const [documentUrls, photoUrls] = await Promise.all([
      signedUrls(KIDS_CAFE_DOCUMENT_BUCKET, documents.map((d) => d.path)),
      signedUrls(KIDS_CAFE_PHOTO_BUCKET, cafe.photos),
    ]);
    return { cafe, priv: privRes.data, documents, documentUrls, photoUrls };
  }, [id]);

  const back = (
    <Link href="/kids-cafes" className="text-sm font-semibold text-muted hover:text-foreground">
      ← 키즈카페 목록
    </Link>
  );

  if (!data) {
    return (
      <>
        {back}
        <div className="mt-4">
          <ErrorText>{error === "데이터가 없어요." ? "키즈카페를 찾지 못했어요." : error}</ErrorText>
          {loading ? <Loading /> : null}
        </div>
      </>
    );
  }

  const today = seoulToday();
  const { cafe, priv, documents } = data;
  const row: CafeRow = { ...cafe, private: priv, documents };
  const stage = cafeStage(row, today);
  const sellerStatus = cafe.seller?.status ?? "pending";

  return (
    <>
      {back}
      <div className="mb-6 mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {cafe.name} {cafe.branch_name}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {cafe.neighborhood ? `${cafe.neighborhood.sigungu} ${cafe.neighborhood.dong} · ` : ""}
            업체 상태 {label(SELLER_STATUS_LABELS, sellerStatus)}
          </p>
        </div>
        <Badge tone={STAGE_TONE[stage]}>{KIDS_CAFE_STAGE_LABELS[stage]}</Badge>
      </div>
      <ErrorText>{error}</ErrorText>

      <div className="grid gap-5 xl:grid-cols-2 xl:items-start">
        <div className="grid gap-5">
          <ReviewActions review={data} row={row} stage={stage} today={today} onChanged={reload} />
          <SafetyCard review={data} onChanged={reload} />
          <OpsCard review={data} onChanged={reload} />
        </div>
        <div className="grid gap-5">
          <DocumentsCard review={data} onChanged={reload} />
          <ApplicationCard review={data} />
        </div>
      </div>
    </>
  );
}
