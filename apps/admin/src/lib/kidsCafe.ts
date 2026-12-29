import {
  daysBetween,
  KIDS_CAFE_DOCUMENT_LABELS,
  KIDS_CAFE_EXPIRY_NOTICE_DAYS,
  KIDS_CAFE_RECHECK_DAYS,
  kidsCafeStage,
  label,
  requiredKidsCafeDocuments,
  type KidsCafe,
  type KidsCafeStage,
} from "@mompick/shared";

import type { Tone } from "@/components/ui";

// 목록·상세에서 함께 쓰는 키즈카페 한 줄 (업체 상태·비공개 정보·서류를 붙여서)
export type CafeRow = Pick<
  KidsCafe,
  | "id"
  | "name"
  | "branch_name"
  | "status"
  | "play_facilities"
  | "food_info"
  | "inspection_status"
  | "inspection_expires_at"
  | "insurance_status"
  | "insurance_expires_at"
  | "verified_at"
  | "owner_confirmed_at"
  | "submitted_at"
  | "published_at"
  | "created_at"
> & {
  seller: { id: string; status: string } | null;
  neighborhood: { sigungu: string; dong: string } | null;
  private: { promotion_terms: string } | null;
  documents: { kind: string; checked_at: string | null }[];
};

export const CAFE_ROW_COLUMNS =
  "id, name, branch_name, status, play_facilities, food_info, inspection_status, inspection_expires_at, insurance_status, insurance_expires_at, verified_at, owner_confirmed_at, submitted_at, published_at, created_at, seller:sellers(id, status), neighborhood:neighborhoods(sigungu, dong), private:kids_cafe_private(promotion_terms), documents:kids_cafe_documents(kind, checked_at)";

export const STAGE_TONE: Record<KidsCafeStage, Tone> = {
  draft: "gray",
  reviewing: "yellow",
  rejected: "gray",
  approved: "blue",
  published: "green",
  expired: "red",
  hidden: "gray",
  suspended: "red",
};

export function cafeStage(row: CafeRow, today: string): KidsCafeStage {
  return kidsCafeStage(row, row.seller?.status ?? "pending", today);
}

export type Check = { key: "seller" | "documents" | "inspection" | "insurance" | "terms" | "owner" | "verified"; label: string; done: boolean; detail: string };

// 공개 전에 갖춰야 할 것 (DB 는 입점 확정·안전검사·보험·업체 확인·정보 확인 날짜를 다시 확인한다)
export function publishChecks(row: CafeRow, today: string): Check[] {
  const checked = new Set(row.documents.filter((d) => d.checked_at).map((d) => d.kind));
  const missingDocs = requiredKidsCafeDocuments(row).filter((kind) => !checked.has(kind));
  const inspectionOk =
    row.inspection_status === "not_applicable" ||
    (row.inspection_status === "verified" && !!row.inspection_expires_at && row.inspection_expires_at >= today);
  const insuranceOk = row.insurance_status === "verified" && !!row.insurance_expires_at && row.insurance_expires_at >= today;
  return [
    { key: "seller", label: "입점 확정", done: row.seller?.status === "active", detail: "" },
    {
      key: "documents",
      label: "필수 서류 확인",
      done: missingDocs.length === 0,
      detail: missingDocs.length ? `${missingDocs.map((kind) => label(KIDS_CAFE_DOCUMENT_LABELS, kind)).join(", ")} 확인 전` : "",
    },
    {
      key: "inspection",
      label: "놀이시설 안전검사",
      done: inspectionOk,
      detail: row.inspection_status === "not_applicable" ? "해당 없음" : row.inspection_expires_at ? `${row.inspection_expires_at}까지` : "",
    },
    { key: "insurance", label: "보험", done: insuranceOk, detail: row.insurance_expires_at ? `${row.insurance_expires_at}까지` : "" },
    { key: "terms", label: "상호 홍보 합의 작성", done: !!row.private?.promotion_terms, detail: "" },
    { key: "owner", label: "업체의 완성 페이지 확인", done: !!row.owner_confirmed_at, detail: "" },
    { key: "verified", label: "정보 확인 날짜", done: !!row.verified_at, detail: row.verified_at ?? "" },
  ];
}

// 만료가 다가오는 안전 서류 (공개 중인 곳만 의미가 있다)
export function expiringSoon(row: CafeRow, today: string): { label: string; days: number }[] {
  const items: { label: string; days: number }[] = [];
  if (row.inspection_status === "verified" && row.inspection_expires_at) {
    items.push({ label: "안전검사", days: daysBetween(today, row.inspection_expires_at) });
  }
  if (row.insurance_status === "verified" && row.insurance_expires_at) {
    items.push({ label: "보험", days: daysBetween(today, row.insurance_expires_at) });
  }
  return items.filter((item) => item.days <= KIDS_CAFE_EXPIRY_NOTICE_DAYS);
}

// action: 운영팀이 지금 할 일 / warn: 곧 챙길 일 / wait: 업체를 기다리는 중 / none: 할 일 없음
export type Todo = { level: "action" | "warn" | "wait" | "none"; text: string };

export function cafeTodo(row: CafeRow, today: string): Todo {
  const stage = cafeStage(row, today);
  const newDocs = row.documents.some((d) => !d.checked_at);
  switch (stage) {
    case "draft":
      return { level: "none", text: "업체가 신청서를 쓰는 중" };
    case "reviewing":
      return { level: "action", text: "신청 검토: 입점 확정 또는 보완 요청" };
    case "rejected":
      return { level: "wait", text: "업체의 보완·다시 제출을 기다리는 중" };
    case "approved": {
      const open = publishChecks(row, today).filter((c) => !c.done);
      if (!open.length) return { level: "action", text: "모두 갖췄어요. 공개하기" };
      if (newDocs) return { level: "action", text: "올라온 서류 확인" };
      const keys = new Set(open.map((c) => c.key));
      if (keys.has("terms")) return { level: "action", text: "상호 홍보 합의 작성" };
      if ((keys.has("inspection") || keys.has("insurance")) && !keys.has("documents")) {
        return { level: "action", text: "안전검사·보험 확인과 만료일 입력" };
      }
      if (keys.has("verified") && !keys.has("documents")) return { level: "action", text: "정보 확인 날짜 입력" };
      if (keys.has("documents")) return { level: "wait", text: "업체의 서류 제출을 기다리는 중" };
      if (keys.has("owner")) return { level: "wait", text: "업체의 완성 페이지 확인을 기다리는 중" };
      return { level: "action", text: open.map((c) => c.label).join(", ") };
    }
    case "published": {
      if (newDocs) return { level: "action", text: "새로 올라온 서류 확인" };
      const soon = expiringSoon(row, today);
      if (soon.length) {
        return { level: "warn", text: `${soon.map((s) => `${s.label} 만료 ${s.days}일 전`).join(", ")} · 새 서류 요청` };
      }
      if (!row.verified_at || daysBetween(row.verified_at, today) >= KIDS_CAFE_RECHECK_DAYS) {
        return { level: "warn", text: "요금·영업시간 다시 확인 (3개월마다)" };
      }
      return { level: "none", text: "공개 중" };
    }
    case "expired":
      return newDocs
        ? { level: "action", text: "새 서류 확인 후 만료일 고치기" }
        : { level: "action", text: "만료: 부모 화면에서 빠졌어요. 새 서류 요청" };
    case "hidden":
      return { level: "none", text: "숨김" };
    case "suspended":
      return { level: "none", text: "업체 정지" };
  }
}

// 업체가 공개 전에 확인하는 상호 홍보 합의의 기본 틀 (운영팀이 업체에 맞게 고쳐서 저장한다)
export const PROMOTION_TERMS_TEMPLATE = `· 맘픽은 광고비와 수수료 없이 키즈카페를 소개합니다.
· 예약·결제·환불은 업체의 예약 링크와 전화로 진행되며, 맘픽은 예약·결제에 관여하지 않습니다.
· 맘픽 회원 혜택은 업체가 신청서에 적은 기간과 조건대로 제공합니다.
· 서로 알리는 방법: (예: 맘픽 앱·SNS 소개, 매장 안내물 — 업체와 정한 내용을 적어 주세요)
· 요금·영업시간이 바뀌면 운영팀에 알려 주세요. 3개월마다 함께 다시 확인합니다.
· 안전검사·보험이 만료되면 새 서류를 확인할 때까지 페이지가 잠시 내려갑니다.
· 어느 쪽이든 원하면 언제든 소개를 멈출 수 있습니다.`;
