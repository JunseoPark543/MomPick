import Image from "next/image";
import Link from "next/link";

import { PARTNER_EMAIL, PRIVACY_URL, TERMS_URL } from "@/lib/links";

export function SiteHeader() {
  return (
    <header className="bg-white">
      <div className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-6">
        <Link href="/" aria-label="맘픽 홈">
          <Image src="/brand/logo-header.png" alt="맘픽" width={68} height={38} preload />
        </Link>
        <nav aria-label="주 메뉴" className="flex items-center gap-4 text-[15px] font-semibold text-sub sm:gap-8">
          <Link href="/" className="hover:text-foreground">
            서비스
          </Link>
          <Link
            href="/partners"
            className="inline-flex min-h-11 items-center rounded-full border border-brand/35 bg-brand/10 px-4 font-bold text-foreground transition-colors hover:bg-brand/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            입점하기
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-soft">
      <div className="mx-auto max-w-[1100px] px-6 py-12 text-sm text-muted">
        <div className="flex flex-wrap gap-x-6 gap-y-2 font-semibold text-sub">
          <Link href="/partners" className="hover:text-foreground">
            입점 안내
          </Link>
          <Link href="/partners/apply" className="hover:text-foreground">
            입점 신청서
          </Link>
          <a href={TERMS_URL} className="hover:text-foreground">
            이용약관
          </a>
          <a href={PRIVACY_URL} className="font-bold text-foreground">
            개인정보처리방침
          </a>
        </div>
        <p className="mt-8 leading-6">맘픽은 0~24개월 아이를 키우는 보호자를 위한 동네 육아 서비스예요. 지금은 동네 커뮤니티와 중고거래를 먼저 열었어요.</p>
        <p className="mt-2 leading-6">문의 <a href={`mailto:${PARTNER_EMAIL}`} className="font-semibold text-sub hover:text-foreground">{PARTNER_EMAIL}</a></p>
        <p className="mt-2 font-bold text-sub">© MomPick</p>
      </div>
    </footer>
  );
}
