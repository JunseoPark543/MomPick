import type { Metadata } from "next";
import Image from "next/image";

import { KIDS_CAFE_NOTICES } from "@mompick/shared";

import PartnerVisitTracker from "@/components/PartnerVisitTracker";
import { SELLER_SIGNUP_URL } from "@/lib/links";
import { photo } from "@/lib/photos";

export const metadata: Metadata = {
  title: "맘픽 지역 제휴와 키즈카페 입점 안내",
  description: "병원과 산후조리원의 퇴소 후 이용 안내, 지역 제휴 문의와 키즈카페 무료 입점을 소개합니다.",
};

const WHY = [
  {
    title: "광고비·수수료 없이",
    text: "맘픽은 키즈카페를 무료로 소개하고 서로 홍보해요. 입점비, 광고비, 예약 수수료를 받지 않아요.",
  },
  {
    title: "월령과 동네로 찾는 부모",
    text: "맘픽 회원은 어린 아이를 키우는 보호자예요. 지역, 이용 월령, 영아 전용 공간, 수유실, 주차로 우리 아이에게 맞는 곳을 찾아요.",
  },
  {
    title: "예약은 업체에서 그대로",
    text: "상세 화면 아래의 '업체에서 예약하기'와 '전화하기'가 업체 예약 페이지와 전화로 바로 이어져요. 예약·결제·환불은 업체가 맡아요.",
  },
];

const STEPS = [
  { title: "가입하고 신청서 작성", text: "담당자 이메일로 가입한 뒤 요금·영업시간·이용 기준·사진을 단계별로 적어요. 중간에 저장할 수 있어요." },
  { title: "운영팀 검토", text: "맘픽 운영팀이 신청 내용을 읽고 입점을 확정하거나, 고칠 부분을 신청 현황 화면으로 안내해요." },
  { title: "서류와 페이지 확인", text: "입점이 확정되면 서류를 올리고, 부모에게 보일 완성 페이지와 상호 홍보 합의를 확인해요." },
  { title: "맘픽에 공개", text: "운영팀이 서류의 상호·주소·만료일을 신청 내용과 대조한 뒤 부모에게 공개해요." },
];

const PREPARE = [
  {
    title: "신청할 때",
    text: "상호·지점명, 주소, 전화, 예약 링크(있으면), 요금과 기본 이용 시간, 요일별 영업시간, 이용 월령과 보호자 동반 기준, 주차, 취소·환불 규정, 사업자 정보, 매장 사진 3장 이상",
  },
  {
    title: "입점이 확정된 뒤",
    text: "사업자등록증, 업종 신고증, 놀이시설 안전검사 합격증과 만료일(해당 시설이 있을 때), 보험증권과 만료일, 식품접객업 신고증(음식을 팔 때), 사고 발생 시 연락처",
  },
  {
    title: "공개한 뒤",
    text: "요금과 영업시간은 3개월마다 함께 다시 확인해요. 안전검사·보험이 끝나기 전에 새 서류를 받아요. 만료일이 지나면 페이지가 잠시 내려가요.",
  },
];

export default function PartnersPage() {
  const hero = photo("kids-cafe", "키즈카페에서 노는 아이");

  return (
    <div className="mx-auto max-w-[1100px] px-6">
      <PartnerVisitTracker />
      <section id="local" className="mt-10 rounded-[28px] bg-soft px-6 py-10 md:p-14">
        <p className="font-bold text-brand">산부인과 · 산후조리원 · 지역 기관 제휴</p>
        <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight md:text-5xl">집에 돌아간 뒤에도<br />동네와 이어지도록</h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-sub">퇴소 선물이나 안내문에 전용 QR을 붙여 보세요. 예비 부모는 출생 연월 없이 동네에 먼저 참여하고, 출산 후에는 같은 달에 태어난 동기들을 만날 수 있어요.</p>
        <dl className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["어디에 보이나요?", "QR을 열면 기관명, 지역, 합의한 안내와 선택한 현장 혜택이 보여요. 광고는 후기와 구분해요."],
            ["비용은 얼마인가요?", "시범 지역과 기간, 혜택 범위에 따라 사전에 협의해요. 정해진 금액이나 자동 결제는 없어요."],
            ["무엇을 받나요?", "안내 열람 수, 가입 수와 쿠폰 사용 건수를 모아 전해 드려요. 회원 명단과 개별 대화는 공유하지 않아요."],
          ].map(([title,body])=><div key={title} className="rounded-2xl bg-white p-5">
            <dt className="font-bold">{title}</dt><dd className="mt-2 leading-7 text-sub">{body}</dd>
          </div>)}
        </dl>
        <div className="mt-8 flex flex-wrap items-center gap-5">
          <a className="rounded-2xl bg-brand px-5 py-4 font-bold text-white" href="mailto:mompik2026@gmail.com?subject=맘픽%20지역%20제휴%20문의">지역 제휴 문의하기 ↗</a>
          <a href="#shop" className="font-semibold underline underline-offset-4">키즈카페 입점 안내 보기</a>
        </div>
      </section>
      <section id="shop" className="pb-16 pt-20 md:pb-24 md:pt-28">
        <p className="font-bold text-brand">키즈카페 무료 입점</p>
        <h2 className="mt-4 text-[36px] font-bold leading-[1.25] tracking-[-0.03em] md:text-[64px]">
          우리 아이 키즈카페를 찾는
          <br />
          부모에게 소개하세요
        </h2>
        <p className="mt-6 max-w-[600px] text-[18px] leading-[1.75] text-sub md:text-[20px]">
          맘픽은 광고비와 수수료 없이 키즈카페를 소개해요. 부모는 맘픽에서 요금·영업시간·이용 기준을 보고, 예약과 결제는 업체의 예약 링크와 전화로 진행해요.
        </p>
        <ApplyLink className="mt-10" primary />
      </section>

      {hero ? (
        <div className="relative mb-24 aspect-[27/11] overflow-hidden rounded-[24px] bg-soft">
          <Image src={hero.src} alt={hero.alt} fill sizes="1100px" className="object-cover" priority />
        </div>
      ) : null}

      <section className="border-t border-line py-16 md:py-24">
        <h2 className="text-[28px] font-bold leading-snug md:text-[34px]">왜 맘픽인가요</h2>
        <div className="mt-14 grid gap-x-10 gap-y-12 md:grid-cols-3">
          {WHY.map((w) => (
            <div key={w.title}>
              <h3 className="text-[20px] font-bold">{w.title}</h3>
              <p className="mt-3 text-[15px] leading-[1.7] text-sub">{w.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-line py-16 md:py-24">
        <h2 className="text-[28px] font-bold leading-snug md:text-[34px]">입점 절차</h2>
        <ol className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <p className="text-sm font-semibold text-muted">{String(i + 1).padStart(2, "0")}</p>
              <h3 className="mt-1 text-[20px] font-bold">{s.title}</h3>
              <p className="mt-3 text-[15px] leading-[1.7] text-sub">{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="border-t border-line py-16 md:py-24">
        <h2 className="text-[28px] font-bold leading-snug md:text-[34px]">준비할 것</h2>
        <div className="mt-14 grid gap-x-10 gap-y-12 md:grid-cols-3">
          {PREPARE.map((f) => (
            <div key={f.title}>
              <h3 className="text-[20px] font-bold">{f.title}</h3>
              <p className="mt-3 text-[15px] leading-[1.7] text-sub">{f.text}</p>
            </div>
          ))}
        </div>
        <div className="mt-14 max-w-[680px] space-y-2 text-[15px] leading-[1.7] text-sub">
          <p>{KIDS_CAFE_NOTICES.role} 안전 정보는 업체가 제출한 서류를 기준으로 보여 주며, 맘픽이 시설의 안전을 보증하지는 않아요.</p>
          <p>서류 사본은 주민등록번호 뒷자리를 가리고 올려 주세요. 이유식 등 상품 판매 업체의 입점은 준비 중이에요.</p>
        </div>
        <ApplyLink className="mt-10" />
      </section>
    </div>
  );
}

// 판매자 웹(키즈카페 입점 신청) 주소가 없으면 "준비 중"으로 보인다 (주소는 lib/links.ts)
function ApplyLink({ className = "", primary = false }: { className?: string; primary?: boolean }) {
  if (!SELLER_SIGNUP_URL) {
    return <p className={`text-[17px] font-semibold text-muted ${className}`}>입점 신청 화면을 준비하고 있어요</p>;
  }
  const appearance = primary
    ? "inline-flex min-h-13 items-center justify-center rounded-full bg-brand px-6 text-[17px] font-bold text-foreground transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
    : "inline-block text-[17px] font-semibold text-brand hover:underline";
  return (
    <a href={SELLER_SIGNUP_URL} className={`${appearance} ${className}`}>
      키즈카페 입점 신청하기 ↗
    </a>
  );
}
