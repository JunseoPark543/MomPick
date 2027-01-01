import type { Metadata } from "next";

import ApplyForm from "@/components/ApplyForm";
import { PARTNER_EMAIL } from "@/lib/links";

export const metadata: Metadata = {
  title: "맘픽 입점 신청서",
  description: "이유식, 키즈카페, 유아용품 등 육아 관련 가게의 맘픽 입점 신청 양식과 약관입니다.",
};

const ABOUT = [
  "맘픽에 상호, 소개, 상품 정보, 주문·예약 링크를 게시합니다.",
  "주문, 결제, 배송, 환불, A/S는 입점사 채널에서 입점사가 책임집니다.",
  "원하시면 맘픽 인스타그램·유튜브 홍보에도 자료를 사용합니다.",
];

const HOW = [
  "업종을 고르고 서류를 준비합니다.",
  "아래 양식을 작성하고 동의 항목을 확인합니다.",
  "'신청서 만들기'를 누른 뒤 내용을 복사해 메일에 붙여 넣습니다.",
  "준비한 서류를 메일에 첨부해 보냅니다.",
  "영업일 7일 안에 확인합니다. 보완 요청을 받으면 14일 안에 보내 주세요.",
  "승인 메일을 받고 소개 내용을 확인하면, 맘픽 오픈 일정에 맞춰 노출됩니다.",
];

const TERMS = [
  ["1. 목적", "맘픽의 입점과 노출에 관한 권리·의무를 정합니다."],
  ["2. 서비스", "맘픽은 입점사 정보와 연결 링크를 게시합니다. 주문, 결제, 예약, 배송은 입점사 채널에서 이뤄집니다."],
  ["3. 비용", "입점비, 판매 수수료, 광고비, 월 이용료는 없습니다. 유료 전환 시 30일 전에 알리고 별도 동의를 받으며, 동의하지 않으면 청구하지 않고 불이익 없이 종료할 수 있습니다."],
  ["4. 맘픽의 지위", "맘픽은 통신판매의 당사자가 아니며 상품·서비스를 직접 판매하거나 보증하지 않습니다. 이 사실을 소비자가 쉽게 알 수 있게 게시합니다."],
  ["5. 입점사의 책임", "품질과 안전, 판매, 결제, 배송, 교환·환불, A/S, 고객 응대는 입점사가 책임집니다. 식품위생, 어린이 안전, 표시·광고, 소비자보호, 개인정보 법령을 지킵니다. 입점사 귀책으로 맘픽에 손해가 생기면 배상합니다. 다만 맘픽의 고의·과실이나 법령상 맘픽의 책임은 면제되지 않습니다."],
  ["6. 서류와 정보", "사실인 서류를 제출합니다. 신고·인증·보험의 갱신, 만료, 취소나 행정처분·리콜은 7일 안에 알립니다."],
  ["7. 게시 정보", "과장·허위 표현, 질병 예방·치료 효과 표현, 타인의 권리를 침해하는 사진·글은 게시할 수 없습니다."],
  ["8. 분쟁 처리", "입점사는 소비자 불만에 성실히 대응하고, 맘픽은 불만을 전달하며 사실 확인과 해결을 돕습니다."],
  ["9. 중지·취소", "서류가 허위·위조이거나, 필수 신고·인증·보험이 없어지거나, 안전에 급한 위험이 있으면 즉시 노출 중지 또는 입점 취소할 수 있습니다. 그 밖의 위반은 7일 이상 시정 기간을 줍니다. 사유는 서면이나 메일로 알리며 14일 안에 소명할 수 있습니다."],
  ["10. 기간·해지", "승인일부터 1년이며 별도 의사가 없으면 1년씩 연장합니다. 입점사는 언제든 종료를 요청할 수 있습니다. 맘픽이 서비스를 중단하려면 30일 전에 알립니다."],
  ["11. 변경", "약관 변경은 7일 전, 불리한 변경은 30일 전에 알립니다."],
  ["12. 관할", "분쟁은 먼저 협의하고, 해결되지 않으면 민사소송법상 관할 법원에서 다룹니다."],
];

const PRIVACY = [
  ["심사·사업자 확인", "대표자명, 사업장 주소, 연락처, 서류에 적힌 개인정보. 반려·철회 시 30일, 승인 시 입점 종료 후 6개월 보관."],
  ["운영·문의·분쟁 대응", "담당자 이름, 전화번호, 이메일. 입점 종료 후 6개월 보관."],
  ["소비자 고지(맘픽에 공개)", "상호, 대표자명, 주소, 고객 문의 전화, 사업자등록번호. 입점 종료 시까지."],
  ["선택(안내 발송)", "담당자 이메일·전화번호. 동의 철회 또는 입점 종료 시까지."],
];

const PROMO = [
  "대상: 상호, 로고, 상품·매장 사진, 영상, 소개 글. 선택한 채널에만 사용합니다. 비용은 없습니다.",
  "크기 조절, 자르기, 자막, 요약은 할 수 있으나 사실과 다르게 바꾸지 않습니다.",
  "저작권은 원 권리자에게 있고, 입점사는 자료를 제공할 권한이 있어야 합니다.",
  "얼굴을 알아볼 수 있는 어린이 사진·영상은 보호자 서면 동의를 받은 것만 보내 주세요.",
  "철회하면 7일 안에, 입점 종료 시 30일 안에 삭제 또는 비공개합니다. 타인이 이미 저장·공유한 사본은 삭제가 어려울 수 있습니다.",
];

const END = [
  "접수 확인: 영업일 3일 이내",
  "맘픽 페이지 비공개: 3일 이내",
  "SNS 게시물: 30일 이내 (여러 가게가 나온 영상은 편집 협의)",
  "종료 전 주문·예약·환불·A/S는 입점사가 끝까지 처리합니다.",
];

const sectionClass = "border-t border-line py-14 md:py-20";
const h2Class = "text-[26px] font-bold leading-snug md:text-[32px]";
const detailsClass = "rounded-2xl bg-soft px-6 py-5";
const summaryClass = "cursor-pointer text-[17px] font-bold";

export default function ApplyPage() {
  return (
    <div className="mx-auto max-w-[760px] px-6">
      <header className="pb-14 pt-16 md:pb-20 md:pt-24">
        <p className="font-bold text-brand">맘픽 입점 신청서</p>
        <h1 className="mt-4 text-[34px] font-bold leading-[1.3] tracking-[-0.03em] md:text-[52px]">
          육아에 필요한 가게를
          <br />
          부모님께 소개합니다
        </h1>
        <p className="mt-5 flex flex-wrap gap-2 text-[14px] font-semibold">
          <span className="rounded-full border border-brand/35 bg-brand/10 px-3 py-1">입점비 · 수수료 · 광고비 0원</span>
          <span className="rounded-full bg-soft px-3 py-1 text-sub">오픈 준비 중</span>
        </p>
        <p className="mt-6 text-[18px] leading-[1.75] text-sub">
          맘픽은 웹사이트, 인스타그램, 유튜브를 운영합니다. 웹사이트에 함께할 이유식, 키즈카페, 유아용품 등 육아 관련 가게를 모집합니다.
        </p>
        <nav aria-label="신청서 안내" className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-semibold text-sub">
          <a href="#how" className="hover:text-foreground">하는 방법</a>
          <a href="#apply" className="hover:text-foreground">신청 양식</a>
          <a href="#terms" className="hover:text-foreground">약관</a>
          <a href="#end" className="hover:text-foreground">입점 종료</a>
        </nav>
      </header>

      <section id="about" className={sectionClass}>
        <h2 className={h2Class}>입점하면</h2>
        <ul className="mt-8 list-disc space-y-3 ps-6 text-[17px] leading-[1.7] text-sub">
          {ABOUT.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>

      <section id="how" className={`${sectionClass} scroll-mt-8`}>
        <h2 className={h2Class}>하는 방법</h2>
        <ol className="mt-8 list-decimal space-y-3 ps-6 text-[17px] leading-[1.7] text-sub">
          {HOW.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        <p className="mt-6 text-[15px] leading-[1.7] text-muted">주민등록번호 뒷자리, 건강 정보 등 심사에 필요 없는 내용은 가리고 보내 주세요.</p>
      </section>

      <section id="apply" className={`${sectionClass} scroll-mt-8`}>
        <h2 className={`${h2Class} mb-8`}>신청 양식</h2>
        <ApplyForm />
      </section>

      <section className={sectionClass}>
        <h2 className={h2Class}>약관과 동의 내용</h2>
        <div className="mt-8 space-y-3">
          <details id="terms" className={`${detailsClass} scroll-mt-8`}>
            <summary className={summaryClass}>입점 약관</summary>
            <div className="mt-4 space-y-3 text-[15px] leading-[1.7] text-sub">
              {TERMS.map(([title, body]) => (
                <p key={title}>
                  <b className="text-foreground">{title}</b> {body}
                </p>
              ))}
            </div>
          </details>
          <details id="privacy" className={`${detailsClass} scroll-mt-8`}>
            <summary className={summaryClass}>개인정보 수집·이용</summary>
            <div className="mt-4 space-y-3 text-[15px] leading-[1.7] text-sub">
              {PRIVACY.map(([title, body]) => (
                <p key={title}>
                  <b className="text-foreground">{title}</b>: {body}
                </p>
              ))}
              <p>
                보유 기간이 끝나면 5일 안에 파기합니다. 법령이 보존을 요구하는 기록은 따로 보관합니다. 법령 근거 없이 동의 없는 제3자 제공은 하지 않습니다. 필수 동의를 거부할 수 있으나, 거부하면 심사를 진행할 수 없습니다. 선택 동의는 거부해도 불이익이 없습니다.
              </p>
            </div>
          </details>
          <details id="promo" className={`${detailsClass} scroll-mt-8`}>
            <summary className={summaryClass}>홍보물 사용 (선택)</summary>
            <ul className="mt-4 list-disc space-y-2 ps-5 text-[15px] leading-[1.7] text-sub">
              {PROMO.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </details>
        </div>
      </section>

      <section id="end" className={`${sectionClass} scroll-mt-8`}>
        <h2 className={h2Class}>입점 종료</h2>
        <p className="mt-8 text-[17px] leading-[1.7] text-sub">
          위약금 없이 언제든 요청할 수 있습니다. <b className="text-foreground">{PARTNER_EMAIL}</b> 로 제목 <b className="text-foreground">[입점 종료 요청] 상호</b>, 사업자등록번호, 담당자 연락처, 희망 종료일, 삭제 범위를 보내 주세요.
        </p>
        <ul className="mt-4 list-disc space-y-2 ps-6 text-[17px] leading-[1.7] text-sub">
          {END.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </section>

      <p className="border-t border-line py-10 text-[14px] leading-[1.7] text-muted">
        맘픽은 통신판매의 당사자가 아니며, 상품·서비스의 판매와 책임은 각 입점사에 있습니다.
        <br />
        문의 {PARTNER_EMAIL}
      </p>
    </div>
  );
}
