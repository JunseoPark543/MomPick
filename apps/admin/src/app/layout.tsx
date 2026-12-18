import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const appName = "맘픽 관리자";

export const viewport: Viewport = {
  themeColor: "#ffffff",
  colorScheme: "light",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: appName,
  applicationName: appName,
  description: "맘픽 운영 관리 도구",
  appleWebApp: { capable: true, title: appName, statusBarStyle: "default" },
  // Next.js 16의 capable은 mobile-web-app-capable을 생성한다. 이전 iOS용 이름도 제공한다.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: {
    apple: { url: "/apple-touch-icon.png?v=original-color", sizes: "180x180", type: "image/png" },
  },
  // 관리자 화면은 검색 엔진에 노출하지 않는다
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-dvh flex flex-col">{children}</body>
    </html>
  );
}
