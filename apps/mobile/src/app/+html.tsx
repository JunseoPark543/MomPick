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
        <meta name="application-name" content="맘픽" />
        <meta name="theme-color" content="#ED5D66" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="맘픽" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=original-color" />
        <link rel="manifest" href="/manifest.webmanifest?v=original-color" />
        <ScrollViewStyleReset />
        <style>{`
          /* 브라우저 주소창이 열리고 닫혀도 실제 보이는 높이에 맞춘다. */
          #root {
            box-sizing: border-box;
            height: 100dvh;
            padding-bottom: env(safe-area-inset-bottom, 0px);
            background-color: #fff;
          }
        `}</style>
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
      </body>
    </html>
  );
}
