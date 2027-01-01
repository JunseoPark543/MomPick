import ServiceRow from "@/components/ServiceRow";
import { APP_WEB_URL } from "@/lib/links";
import { visual } from "@/lib/photos";

const TRUST = [
  { title: "성인 보호자만", text: "가입자가 만 19세 이상 보호자임을 직접 확인해요. 서버에서도 동의 여부를 확인해요." },
  { title: "아이 정보는 출생 연월만", text: "월령 계산에 필요한 출생 연월만 받아요. 아이 이름·사진·건강 정보는 받지 않아요." },
  { title: "동네는 동 이름까지만", text: "동네를 설정할 때는 동 이름까지만 받아요. 집 주소를 입력할 필요가 없어요." },
  { title: "신고와 차단", text: "불편한 글·매물·채팅은 바로 신고·차단할 수 있어요. 여러 명이 신고한 글과 매물은 먼저 가려지고, 채팅 신고는 운영팀이 검토해요." },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-[1100px] px-6">
      <section className="pb-16 pt-20 md:pb-24 md:pt-28">
        <h1 className="text-[40px] font-bold leading-[1.25] tracking-[-0.03em] md:text-[64px]">
          우리 동네 엄마들과
          <br />
          함께 키우는 육아
        </h1>
        <p className="mt-6 max-w-[560px] text-[18px] leading-[1.75] text-sub md:text-[20px]">
          출산을 준비하는 예비 부모부터 0~24개월 아이를 키우는 보호자까지. 동네 이웃과 육아용품을 나누고, 출산 후에는 같은 달에 태어난 아이의 부모와 이야기해요.
        </p>
        <a
          href={APP_WEB_URL}
          className="mt-10 inline-flex min-h-13 items-center justify-center rounded-full border border-brand/35 bg-brand/10 px-6 text-[17px] font-bold text-foreground transition-colors hover:bg-brand/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
        >
          웹에서 맘픽 둘러보기 ↗
        </a>
      </section>

      <ServiceRow
        title="동네·동기 커뮤니티"
        href={`${APP_WEB_URL}/community`}
        description="우리 구 엄마들이 나누는 동네 정보부터 같은 달에 태어난 아이를 키우는 동기 모임까지. 출처를 단 팩트 체크 댓글로 믿을 수 있는 육아 정보를 함께 만들어요."
        visual={visual("community", "동네 엄마들이 이야기 나누는 모습", { src: "/screens/community.jpg", width: 600, height: 714 })}
      />
      <ServiceRow
        title="유아용품 중고거래"
        href={`${APP_WEB_URL}/used`}
        description="몇 달 쓰고 작아지는 아기 옷, 금방 필요 없어지는 바운서와 카시트. 동네 엄마와 채팅으로 약속을 잡고 만나서 거래하면 수수료가 없어요."
        visual={visual("used", "육아용품을 주고받는 모습", { src: "/screens/used.jpg", width: 600, height: 834 })}
      />

      <section className="border-t border-line py-12">
        <h2 className="text-[22px] font-bold">
          <a href={`${APP_WEB_URL}/market`} className="hover:underline">이유식·육아용품 마켓 ↗</a>
        </h2>
        <p className="mt-3 text-[17px] text-sub">마켓은 준비 중이에요. 주문과 결제는 아직 이용할 수 없어요.</p>
      </section>

      <section className="border-t border-line py-16 md:py-24">
        <h2 className="text-[28px] font-bold leading-snug md:text-[34px]">우리가 지키는 원칙</h2>
        <div className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST.map((t) => (
            <div key={t.title}>
              <h3 className="text-[18px] font-bold">{t.title}</h3>
              <p className="mt-3 text-[15px] leading-[1.7] text-sub">{t.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
