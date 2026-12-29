import { KIDS_CAFE_CONTACT_EMAIL, KIDS_CAFE_NOTICES } from "@mompick/shared";
import Image from "next/image";
import Link from "next/link";

const WHY = [
  {
    title: "무료로 서로 홍보해요",
    text: "광고비와 수수료를 받지 않아요. 맘픽은 사장님의 키즈카페를 부모들에게 소개하고, 사장님은 매장에서 맘픽을 알려 주시면 돼요.",
  },
  {
    title: "예약·결제는 지금처럼",
    text: "맘픽에서 결제하지 않아요. 부모는 상세 화면에서 사장님의 예약 페이지나 전화로 바로 연결돼요.",
  },
  {
    title: "부모가 궁금한 정보를 한 화면에",
    text: "이용 월령, 요금, 영업시간, 수유실·주차, 안전 정보까지 정리해 보여 줘요. 아이 월령과 동네로 찾을 수 있어요.",
  },
];

const STEPS = [
  { title: "가입하고 신청서 작성", text: "단계별 신청서를 쓰고 사진을 올려요. 중간에 저장했다가 이어서 쓸 수 있어요." },
  { title: "운영팀 검토 · 입점 확정", text: "맘픽 운영팀이 신청 내용을 확인하고 입점을 확정해요. 결과는 판매자 웹에서 볼 수 있어요." },
  { title: "서류 제출 · 페이지 확인", text: "사업자등록증·보험증권 같은 서류를 올리고, 완성된 페이지를 미리보기로 확인해요." },
  { title: "맘픽에 공개", text: "운영팀이 서류를 대조한 뒤 공개해요. 요금과 영업시간은 3개월마다 함께 다시 확인해요." },
];

const APPLY_ITEMS = ["대표 사진 3장 이상", "요금과 요일별 영업시간", "이용 월령·보호자 동반 기준", "취소·환불 규정", "대표자명과 사업자등록번호"];
const AFTER_ITEMS = [
  "사업자등록증 사본",
  "업종 신고증 사본",
  "놀이시설 안전검사 합격증 (놀이시설이 있을 때)",
  "보험증권 사본",
  "식품접객업 신고증 (음식을 팔 때)",
];

// 판매자 웹 첫 화면: 키즈카페 입점 안내 (로그인 없이 볼 수 있음)
export default function LandingPage() {
  return (
    <div className="flex-1 bg-white">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
        <div className="flex items-center gap-2">
          <Image src="/brand/logo-header.png" alt="맘픽" width={64} height={36} preload />
          <span className="text-sm font-bold text-muted">키즈카페 입점</span>
        </div>
        <Link href="/login" className="flex min-h-11 items-center px-2 text-[15px] font-semibold">
          로그인
        </Link>
      </header>

      <main className="mx-auto max-w-5xl px-5">
        <section className="py-12 md:py-20">
          <p className="font-bold text-brand">키즈카페 사장님께</p>
          <h1 className="mt-3 text-[32px] font-bold leading-tight tracking-tight md:text-5xl">
            우리 동네 부모에게
            <br />
            키즈카페를 소개하세요
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">
            맘픽은 0~24개월 아이를 키우는 서울 동네 부모들이 모이는 곳이에요. 아이 월령과 동네에 맞는 키즈카페를 찾는 부모에게 사장님의
            공간을 무료로 소개해요.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/signup" className="flex min-h-14 items-center rounded-xl bg-brand px-7 text-lg font-bold text-white">
              입점 신청하기
            </Link>
            <Link href="/my" className="flex min-h-14 items-center rounded-xl border border-line px-7 text-lg font-bold">
              내 신청 현황
            </Link>
          </div>
        </section>

        <section className="border-t border-line py-12 md:py-16">
          <h2 className="text-[26px] font-bold leading-snug md:text-[32px]">맘픽 입점은 이렇게 달라요</h2>
          <div className="mt-8 grid gap-8 md:grid-cols-3">
            {WHY.map((item) => (
              <div key={item.title}>
                <h3 className="text-xl font-bold">{item.title}</h3>
                <p className="mt-2 text-[16px] leading-7 text-muted">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border-t border-line py-12 md:py-16">
          <h2 className="text-[26px] font-bold leading-snug md:text-[32px]">입점 절차</h2>
          <ol className="mt-8 grid gap-6 md:grid-cols-4">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <p className="text-3xl font-extrabold text-brand">{i + 1}</p>
                <h3 className="mt-2 text-lg font-bold">{step.title}</h3>
                <p className="mt-1.5 text-[15px] leading-7 text-muted">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-line py-12 md:py-16">
          <h2 className="text-[26px] font-bold leading-snug md:text-[32px]">미리 준비해 주세요</h2>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            <div>
              <h3 className="text-lg font-bold">신청할 때</h3>
              <ul className="mt-3 space-y-2 text-[16px] leading-7">
                {APPLY_ITEMS.map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="text-lg font-bold">입점이 확정된 뒤, 공개 전에</h3>
              <ul className="mt-3 space-y-2 text-[16px] leading-7">
                {AFTER_ITEMS.map((item) => (
                  <li key={item}>· {item}</li>
                ))}
              </ul>
              <p className="mt-3 text-[15px] font-semibold text-brand">서류의 주민등록번호 뒷자리는 가리고 올려 주세요.</p>
            </div>
          </div>
        </section>

        <section className="border-t border-line py-12 md:py-16">
          <h2 className="text-[26px] font-bold leading-snug md:text-[32px]">맘픽의 역할</h2>
          <ul className="mt-6 space-y-2 text-[16px] leading-7 text-muted">
            <li>{KIDS_CAFE_NOTICES.role}</li>
            <li>{KIDS_CAFE_NOTICES.safety}</li>
            <li>{KIDS_CAFE_NOTICES.visit}</li>
          </ul>
          <Link href="/signup" className="mt-8 inline-flex min-h-14 items-center rounded-xl bg-brand px-7 text-lg font-bold text-white">
            입점 신청하기
          </Link>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-5xl px-5 py-8 text-sm text-muted">
          입점 문의{" "}
          <a className="underline" href={`mailto:${KIDS_CAFE_CONTACT_EMAIL}?subject=${encodeURIComponent("맘픽 키즈카페 입점 문의")}`}>
            {KIDS_CAFE_CONTACT_EMAIL}
          </a>
        </div>
      </footer>
    </div>
  );
}
