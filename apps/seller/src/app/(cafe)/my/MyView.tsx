"use client";

import {
  KIDS_CAFE_CONTACT_EMAIL,
  KIDS_CAFE_STAGE_LABELS,
  kidsCafeStage,
  missingKidsCafeItems,
  type KidsCafeStage,
} from "@mompick/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import DocumentsSection from "@/components/DocumentsSection";
import StartForm from "@/components/StartForm";
import { Badge, Button, Card, ErrorText, Loading, type Tone } from "@/components/ui";
import { friendlyError, useCafe } from "@/lib/cafe";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";

const STEPS = ["신청서 작성", "운영팀 검토", "서류·확인", "맘픽에 공개"];

const STEP_INDEX: Record<KidsCafeStage, number> = {
  draft: 0,
  reviewing: 1,
  rejected: 1,
  approved: 2,
  published: 3,
  expired: 3,
  hidden: 3,
  suspended: 3,
};

const STAGE_TONE: Record<KidsCafeStage, Tone> = {
  draft: "gray",
  reviewing: "yellow",
  rejected: "red",
  approved: "blue",
  published: "green",
  expired: "red",
  hidden: "gray",
  suspended: "red",
};

const STAGE_TEXT: Record<KidsCafeStage, string> = {
  draft: "신청서를 끝까지 채우고 제출해 주세요. 쓰던 내용은 저장해 두었다가 이어서 쓸 수 있어요.",
  reviewing: "맘픽 운영팀이 신청 내용을 확인하고 있어요. 결과는 이 화면에서 볼 수 있어요. 검토 중에도 신청서를 고칠 수 있어요.",
  rejected: "아래 운영팀 안내를 보고 신청서를 보완한 뒤 다시 제출해 주세요.",
  approved: "입점이 확정됐어요. 공개 전에 서류를 올리고, 완성된 페이지를 확인해 주세요. 운영팀이 서류를 대조한 뒤 공개해요.",
  published: "맘픽에서 부모들에게 소개되고 있어요. 요금·영업시간이 바뀌면 운영팀에 알려 주세요. 3개월마다 다시 확인해요.",
  expired: "안전검사 또는 보험 서류가 만료되어 부모 화면에서 잠시 빠졌어요. 새 서류를 올려 주시면 운영팀이 확인 후 다시 보여요.",
  hidden: "지금은 부모 화면에 보이지 않아요. 아래 운영팀 안내를 확인해 주세요.",
  suspended: "입점이 정지되었어요. 맘픽 운영팀에 문의해 주세요.",
};

type Contact = {
  manager_name: string;
  manager_phone: string;
  manager_email: string;
  emergency_phone: string;
  promotion_terms: string;
  consent_at: string | null;
  review_message: string;
};

// 신청 현황: 지금 단계, 운영팀 안내, 서류, 공개 전 페이지 확인
export default function MyView() {
  const router = useRouter();
  const { email, cafe, seller, reload } = useCafe();
  const [confirming, setConfirming] = useState(false);
  const [actionError, setActionError] = useState("");

  const { data: contact, error: contactError, reload: reloadContact } = useLoad<Contact | null>(async () => {
    if (!cafe) return null;
    const { data, error } = await supabase().rpc("get_kids_cafe_contact", { p_cafe: cafe.id });
    if (error) throw new Error("담당자 정보를 불러오지 못했어요.");
    return data[0] ?? null;
  }, [cafe?.id]);

  if (!cafe || !seller) {
    return (
      <StartForm
        email={email}
        onStarted={async () => {
          await reload();
          router.push("/apply");
        }}
      />
    );
  }

  const stage = kidsCafeStage(cafe, seller.status);
  const current = STEP_INDEX[stage];
  const missing = contact !== null ? missingKidsCafeItems(cafe, contact) : [];
  const sellerActive = seller.status === "active";

  async function confirmPage() {
    if (!cafe || !window.confirm("미리보기의 내용과 상호 홍보 합의를 확인했나요? 확인 후 운영팀이 공개를 준비해요.")) return;
    setConfirming(true);
    setActionError("");
    const { error } = await supabase().rpc("confirm_kids_cafe", { p_cafe: cafe.id });
    setConfirming(false);
    if (error) return setActionError(friendlyError(error, "확인하지 못했어요. 잠시 후 다시 시도해 주세요."));
    await reload();
  }

  return (
    <>
      <div className="mb-5">
        <p className="text-sm font-semibold text-brand">신청 현황</p>
        <h1 className="mt-1 text-2xl font-bold">
          {cafe.name} {cafe.branch_name}
        </h1>
      </div>

      <ol className="mb-5 grid grid-cols-4 gap-1.5">
        {STEPS.map((label, i) => (
          <li key={label} className="text-center">
            <div className={`h-1.5 rounded-full ${i <= current ? "bg-brand" : "bg-line"}`} />
            <p className={`mt-2 text-xs leading-snug md:text-sm ${i === current ? "font-bold text-foreground" : "text-muted"}`}>{label}</p>
          </li>
        ))}
      </ol>

      <ErrorText>{contactError || actionError}</ErrorText>

      <Card className="mb-4">
        <Badge tone={STAGE_TONE[stage]}>{KIDS_CAFE_STAGE_LABELS[stage]}</Badge>
        <p className="mt-3 text-[15px] leading-7">{STAGE_TEXT[stage]}</p>
        {stage === "draft" && contact ? (
          <p className="mt-2 text-sm text-muted">
            {missing.length ? `아직 비어 있는 필수 항목: ${missing.join(", ")}` : "필수 항목을 모두 채웠어요. 신청서 마지막 단계에서 제출해 주세요."}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-2">
          {stage === "draft" ? (
            <Link href="/apply" className="rounded-xl bg-brand px-5 py-3 font-bold text-white">
              신청서 이어 쓰기
            </Link>
          ) : null}
          {stage === "reviewing" || stage === "approved" ? (
            <Link href="/apply" className="rounded-xl border border-line bg-white px-5 py-3 font-bold">
              신청서 수정하기
            </Link>
          ) : null}
          {stage === "rejected" ? (
            <Link href="/apply" className="rounded-xl bg-brand px-5 py-3 font-bold text-white">
              보완하고 다시 제출하기
            </Link>
          ) : null}
          <Link href="/preview" className="rounded-xl border border-line bg-white px-5 py-3 font-bold">
            미리보기
          </Link>
        </div>
      </Card>

      {contact?.review_message ? (
        <Card className="mb-4 border-amber-200 bg-amber-50">
          <p className="text-sm font-bold text-amber-800">맘픽 운영팀 안내</p>
          <p className="mt-2 whitespace-pre-line text-[15px] leading-7 text-amber-900">{contact.review_message}</p>
        </Card>
      ) : null}

      {stage === "approved" ? (
        <Card className="mb-4">
          <h2 className="text-lg font-bold">완성된 페이지 확인</h2>
          <p className="mt-1 text-[15px] text-muted">
            미리보기에서 부모에게 보일 페이지를 확인하고, 아래 상호 홍보 합의 내용에 동의해 주세요. 확인한 뒤 신청서를 고치면 다시 확인해야 해요.
          </p>
          <div className="mt-3 whitespace-pre-line rounded-xl bg-background p-4 text-[15px] leading-7">
            {contact?.promotion_terms || "운영팀이 상호 홍보 합의 내용을 준비하고 있어요. 준비되면 여기에 보여요."}
          </div>
          {cafe.owner_confirmed_at ? (
            <p className="mt-3 rounded-xl bg-green-50 px-4 py-3 text-[15px] font-semibold text-green-700">
              확인을 마쳤어요. 운영팀이 서류를 대조한 뒤 공개해요.
            </p>
          ) : (
            <Button
              variant="primary"
              size="md"
              className="mt-3 min-h-12 w-full"
              disabled={confirming || !contact?.promotion_terms}
              onClick={confirmPage}>
              {confirming ? "확인 중…" : "페이지와 합의 내용을 확인했어요"}
            </Button>
          )}
        </Card>
      ) : null}

      {sellerActive ? <DocumentsSection cafe={cafe} /> : null}

      <Card className="mb-4">
        <h2 className="text-lg font-bold">담당자</h2>
        {contact === null ? (
          <Loading />
        ) : (
          <dl className="mt-2 grid grid-cols-[6rem_1fr] gap-y-1.5 text-[15px]">
            <dt className="text-muted">이름</dt>
            <dd>{contact.manager_name}</dd>
            <dt className="text-muted">휴대폰</dt>
            <dd>{contact.manager_phone}</dd>
            <dt className="text-muted">이메일</dt>
            <dd className="break-all">{contact.manager_email}</dd>
            <dt className="text-muted">사고 연락처</dt>
            <dd>{contact.emergency_phone || "-"}</dd>
          </dl>
        )}
        <p className="mt-3 text-sm text-muted">
          담당자 정보는 신청서 마지막 단계에서 언제든 고칠 수 있어요.{" "}
          <button className="underline" onClick={() => reloadContact()}>
            새로고침
          </button>
        </p>
      </Card>

      <p className="text-center text-sm text-muted">
        궁금한 점은{" "}
        <a className="underline" href={`mailto:${KIDS_CAFE_CONTACT_EMAIL}?subject=${encodeURIComponent("맘픽 키즈카페 입점 문의")}`}>
          {KIDS_CAFE_CONTACT_EMAIL}
        </a>
        로 보내 주세요.
      </p>
    </>
  );
}
