import type { Metadata } from "next";
import Image from "next/image";

import PartnerVisitTracker from "@/components/PartnerVisitTracker";
import { SELLER_SIGNUP_URL } from "@/lib/links";
import { photo } from "@/lib/photos";

export const metadata: Metadata = {
  title: "맘픽 지역 제휴와 판매자 입점 안내",
  description: "병원과 산후조리원의 퇴소 후 이용 안내, 지역 제휴 문의와 육아용품 판매자 입점을 소개합니다.",
};

const WHY = [
  {
    title: "꼭 필요한 고객이 모인 곳",
    text: "맘픽 회원은 0~24개월 아이를 키우는 보호자예요. 아이 월령과 동네를 바탕으로 지금 필요한 상품을 만나게 돼요.",
  },
  {
    title: "상품별 정기 구독 설정",
    text: "이유식이나 기저귀처럼 자주 사는 상품은 정기 구독을 받을지 미리 정할 수 있어요.",
  },
  {
    title: "오늘의 특가",
    text: "판매자 센터에서 상품별로 특가 가격과 기간을 제안할 수 있어요.",
  },
];

const STEPS = [
  { title: "판매자 회원가입", text: "담당자 이메일로 맘픽 판매자 센터에 가입해요." },
  { title: "입점 신청", text: "업체 이름·소개와 연락처를 적어 신청해요." },
  { title: "운영팀 확인", text: "맘픽 운영팀이 신청 내용을 확인하고 승인해요." },
  { title: "판매 시작", text: "상품과 재고를 올리고, 주문이 오면 배송을 처리해요." },
];

const FEATURES = [
  { title: "상품·재고·특가", text: "사진, 가격, 재고, 정기 구독 여부, 특가 기간을 한 화면에서 관리해요." },
  { title: "주문·배송", text: "내 상품이 담긴 주문만 모아 보고, 송장을 입력해 발송해요." },
  { title: "정기 구독", text: "구독 주기와 다음 배송일을 한눈에 확인해요." },
];

export default function PartnersPage() {
  const hero = photo("partners", "포장을 마친 육아용품");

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
          <a href="#shop" className="font-semibold underline underline-offset-4">판매자 입점 안내 보기</a>
        </div>
      </section>
      <section id="shop" className="pb-16 pt-20 md:pb-24 md:pt-28">
        <h2 className="text-[40px] font-bold leading-[1.25] tracking-[-0.03em] md:text-[64px]">
          아이를 키우는 부모가
          <br />
          모이는 곳에서 판매하세요
        </h2>
        <p className="mt-6 max-w-[560px] text-[18px] leading-[1.75] text-sub md:text-[20px]">
          이유식, 기저귀, 물티슈, 목욕·수유용품, 장난감까지. 마켓 오픈을 준비하고 있어요. 지금 판매자 센터에서 입점을 신청할 수 있어요.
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
        <h2 className="text-[28px] font-bold leading-snug md:text-[34px]">판매자 센터</h2>
        <div className="mt-14 grid gap-x-10 gap-y-12 md:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title}>
              <h3 className="text-[20px] font-bold">{f.title}</h3>
              <p className="mt-3 text-[15px] leading-[1.7] text-sub">{f.text}</p>
            </div>
          ))}
        </div>
        <p className="mt-14 max-w-[640px] text-[15px] leading-[1.7] text-sub">
          쿠폰은 업체 부담·분담·플랫폼 부담 중에서 정해 함께 운영해요. 입점 조건과 수수료는 신청 내용을 확인한 뒤 맘픽 운영팀이 따로 안내드려요.
        </p>
        <ApplyLink className="mt-10" />
      </section>
    </div>
  );
}

// 판매자 웹이 배포되기 전에는 "준비 중"으로 보인다 (주소는 lib/links.ts)
function ApplyLink({ className = "", primary = false }: { className?: string; primary?: boolean }) {
  if (!SELLER_SIGNUP_URL) {
    return <p className={`text-[17px] font-semibold text-muted ${className}`}>판매자 센터 오픈 준비 중이에요</p>;
  }
  const appearance = primary
    ? "inline-flex min-h-13 items-center justify-center rounded-full bg-brand px-6 text-[17px] font-bold text-foreground transition-colors hover:bg-brand/85 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
    : "inline-block text-[17px] font-semibold text-brand hover:underline";
  return (
    <a href={SELLER_SIGNUP_URL} className={`${appearance} ${className}`}>
      입점 신청하기 ↗
    </a>
  );
}
