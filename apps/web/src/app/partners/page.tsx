import type { Metadata } from "next";
import Image from "next/image";

import { KIDS_CAFE_NOTICES } from "@mompick/shared";

import PartnerVisitTracker from "@/components/PartnerVisitTracker";
import TypingWord from "@/components/TypingWord";
import { SELLER_SIGNUP_URL } from "@/lib/links";
import { photo } from "@/lib/photos";

export const metadata: Metadata = {
  title: "맘픽 입점 안내",
  description: "키즈카페·이유식·유아용품·사진관·체험 업체의 맘픽 입점 신청 절차와 준비할 것을 안내합니다.",
};

const BUSINESS_WORDS = ["키즈카페", "이유식", "유아용품", "완구", "의류", "사진관", "체험"];

const WHY = [
  {
    title: "월령과 동네로 찾는 부모",
    text: "맘픽 회원은 어린 아이를 키우는 보호자예요. 동네와 아이 월령에 맞는 업체를 찾아요.",
  },
  {
    title: "업종 상관없이 한 번에 신청",
    text: "키즈카페·놀이공간, 이유식·유아 식품, 유아용품·완구·의류, 사진관·체험까지 같은 신청서로 접수해요.",
  },
  {
    title: "예약과 결제는 업체에서 그대로",
    text: "맘픽은 업체 정보를 소개해요. 예약 링크와 전화가 업체로 바로 이어지고, 예약·결제·환불은 업체가 맡아요.",
  },
];

const STEPS = [
  { title: "가입하고 신청서 작성", text: "담당자 이메일로 가입한 뒤 업종을 고르고 업체 정보·요금·영업시간·사진을 단계별로 적어요. 중간에 저장할 수 있어요." },
  { title: "운영팀 검토", text: "맘픽 운영팀이 신청 내용을 읽고 입점을 확정하거나, 고칠 부분을 신청 현황 화면으로 안내해요." },
  { title: "서류와 페이지 확인", text: "입점이 확정되면 업종에 맞는 서류를 올리고, 부모에게 보일 완성 페이지를 확인해요." },
  { title: "맘픽에 공개", text: "운영팀이 서류의 상호·주소·만료일을 신청 내용과 대조한 뒤 부모에게 공개해요." },
];

const PREPARE = [
  {
    title: "신청할 때",
    text: "상호·지점명, 주소, 전화, 예약·판매 링크(있으면), 요금과 기본 이용 시간, 영업시간, 이용 대상 월령, 취소·환불 규정, 사업자 정보, 매장·상품 사진",
  },
  {
    title: "입점이 확정된 뒤",
    text: "사업자등록증과 업종별 서류. 키즈카페는 업종 신고증·놀이시설 안전검사 합격증·보험증권, 음식을 다루는 업체는 식품 관련 신고증이 필요해요. 사고 발생 시 연락처도 받아요.",
  },
  {
    title: "공개한 뒤",
    text: "요금과 영업시간은 3개월마다 함께 다시 확인해요. 안전검사·보험처럼 기한이 있는 서류는 끝나기 전에 새로 받아요. 만료일이 지나면 페이지가 잠시 내려가요.",
  },
];

export default function PartnersPage() {
  const hero = photo("kids-cafe", "키즈카페에서 노는 아이");

  return (
    <div className="mx-auto max-w-[1100px] px-6">
      <PartnerVisitTracker />
      <section id="shop" className="pb-16 pt-20 md:pb-24 md:pt-28">
        <p className="font-bold text-brand">업체 입점 신청</p>
        <h1 className="mt-4 text-[32px] font-bold leading-[1.3] tracking-[-0.03em] sm:text-[44px] md:text-[64px]">
          <span className="sr-only">부모가 먼저 찾는 키즈카페, 이유식, 유아용품, 완구, 의류, 사진관, 체험 입점 신청</span>
          <span aria-hidden="true">
            부모가 먼저 찾는
            <br />
            <TypingWord words={BUSINESS_WORDS} /> 입점 신청
          </span>
        </h1>
        <p className="mt-6 max-w-[600px] text-[18px] leading-[1.75] text-sub md:text-[20px]">
          키즈카페·놀이공간, 이유식·유아 식품, 유아용품·완구·의류, 사진관·체험 업체의 입점 신청을 받아요. 부모는 맘픽에서 요금·영업시간·이용 기준을 보고, 예약과 결제는 업체의 링크와 전화로 진행해요.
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
          <p>{KIDS_CAFE_NOTICES.role} 안전 정보는 업체가 제출한 서류를 기준으로 보여 주며, 맘픽이 시설과 상품의 안전을 보증하지는 않아요.</p>
          <p>서류 사본은 주민등록번호 뒷자리를 가리고 올려 주세요.</p>
        </div>
        <ApplyLink className="mt-10" />
      </section>
    </div>
  );
}

// 판매자 웹(업체 입점 신청, 새 창으로 열림) 주소가 없으면 "준비 중"으로 보인다 (주소는 lib/links.ts)
function ApplyLink({ className = "", primary = false }: { className?: string; primary?: boolean }) {
  if (!SELLER_SIGNUP_URL) {
    return <p className={`text-[17px] font-semibold text-muted ${className}`}>입점 신청 화면을 준비하고 있어요</p>;
  }
  const appearance = primary
    ? "inline-flex min-h-13 items-center justify-center rounded-full border border-brand/35 bg-brand/10 px-6 text-[17px] font-bold text-foreground transition-colors hover:bg-brand/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
    : "inline-block text-[17px] font-semibold text-brand hover:underline";
  return (
    <a href={SELLER_SIGNUP_URL} target="_blank" rel="noopener noreferrer" className={`${appearance} ${className}`}>
      입점 신청하기 ↗
    </a>
  );
}
