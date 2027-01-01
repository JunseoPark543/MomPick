import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

import { SiteFooter, SiteHeader } from "@/components/SiteChrome";

// 한글 글꼴 Pretendard (OFL-1.1, src/fonts/Pretendard-LICENSE.txt)
const pretendard = localFont({
  src: "../fonts/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://mompik.com"),
  title: "맘픽 — 우리 동네 엄마들과 함께 키우는 육아",
  description: "0~24개월 아이를 키우는 보호자를 위한 맘픽. 같은 동네, 같은 월령의 보호자와 육아 이야기를 나누고 중고 육아용품을 거래해요.",
  openGraph: {
    title: "맘픽 — 우리 동네 엄마들과 함께 키우는 육아",
    description: "동네·동기 커뮤니티에서 육아 이야기를 나누고 이웃과 중고 육아용품을 거래해요.",
    images: ["/logo.png"],
    locale: "ko_KR",
    type: "website",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${pretendard.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <SiteHeader />
        <main className="flex-1">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
