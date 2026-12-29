import { Suspense } from "react";

import CafeShell from "@/components/CafeShell";

// 주소를 읽는 화면은 Suspense 안에 있어야 한다 (Next.js 16 Cache Components 규칙)
export default function CafeLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<p className="p-10 text-center text-muted">확인 중…</p>}>
      <CafeShell>{children}</CafeShell>
    </Suspense>
  );
}
