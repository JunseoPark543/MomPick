import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

export default function RootHtml({ children }: PropsWithChildren) {
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext();

  return (
    <html {...htmlAttributes} lang="ko">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <title>맘픽 — 우리 동네 엄마들과 함께 키우는 육아</title>
        <meta name="description" content="0~24개월 아이를 키우는 보호자를 위한 맘픽. 같은 동네, 같은 월령의 보호자와 육아 이야기를 나누고 중고 육아용품을 거래해요." />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png?v=original-color" />
        <meta name="application-name" content="맘픽" />
        <meta name="theme-color" content="#FFFFFF" />
        <meta name="color-scheme" content="light" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="맘픽" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=original-color" />
        <link rel="manifest" href="/manifest.webmanifest?v=white-splash" />
        <link rel="preload" href="/logo-splash.png" as="image" />
        <ScrollViewStyleReset />
        <style>{`
          /* 화면 끝에서 브라우저 전체가 당겨지지 않게 한다. */
          html, body, #root {
            overscroll-behavior-y: none;
          }
          html, body {
            background-color: #fff;
          }
          /* React Native Web의 세로 ScrollView·FlatList에만 적용한다. */
          #root .r-1rnoaur {
            overscroll-behavior-y: none;
          }
          /* 브라우저 주소창이 열리고 닫혀도 실제 보이는 높이에 맞춘다. */
          #root {
            box-sizing: border-box;
            height: 100dvh;
            padding-bottom: env(safe-area-inset-bottom, 0px);
            background-color: #fff;
          }
          #mompik-startup {
            position: fixed;
            inset: 0;
            z-index: 9999;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #fff;
            animation: mompik-startup-timeout 10s linear forwards;
          }
          #mompik-startup img {
            display: block;
            width: min(46vw, 180px);
            height: auto;
          }
          #mompik-startup[data-ready='true'] {
            animation: mompik-startup-fade 650ms ease-out forwards;
            pointer-events: none;
          }
          @keyframes mompik-startup-fade {
            from { opacity: 1; visibility: visible; }
            to { opacity: 0; visibility: hidden; }
          }
          @keyframes mompik-startup-timeout {
            0%, 96% { opacity: 1; visibility: visible; }
            100% { opacity: 0; visibility: hidden; pointer-events: none; }
          }
          @media (prefers-reduced-motion: reduce) {
            #mompik-startup[data-ready='true'] { animation-duration: 1ms; }
          }
        `}</style>
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        <div id="mompik-startup" role="status" aria-label="맘픽을 여는 중">
          <img src="/logo-splash.png" width={360} height={202} alt="" />
        </div>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
