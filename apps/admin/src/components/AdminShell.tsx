"use client";

import { isSterilizationEnabled } from "@mompick/shared";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import AdminSecondFactor from "@/components/AdminSecondFactor";
import { Button } from "@/components/ui";
import { unregisterPush } from "@/lib/instagram-push";
import { supabase } from "@/lib/supabase";

const MENU = [
  { href: "/", label: "대시보드" },
  { href: "/reports", label: "신고" },
  { href: "/partners", label: "지역 제휴와 QR" },
  { href: "/posts", label: "게시글" },
  { href: "/kids-cafes", label: "키즈카페 입점" },
  { href: "/sellers", label: "상품 업체" },
  ...(isSterilizationEnabled ? [{ href: "/sterilization", label: "살균 신청" }] : []),
  { href: "/orders", label: "주문" },
  { href: "/instagram", label: "인스타그램" },
  { href: "/settings", label: "운영 설정" },
  { href: "/logs", label: "작업 기록" },
] as const;

type GateState = "checking" | "mfa" | "error" | "not-admin" | "ok";

// 관리자 화면의 문지기 + 왼쪽 메뉴. 로그인 안 했으면 로그인 화면으로, 관리자가 아니면 안내만 보여준다.
export default function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [state, setState] = useState<GateState>("checking");
  const [email, setEmail] = useState("");

  useEffect(() => {
    const sb = supabase();
    let cancelled = false;

    sb.auth.getSession().then(async ({ data }) => {
      if (cancelled) return;
      if (!data.session) {
        router.replace("/login");
        return;
      }
      const { data: isAdmin, error } = await sb.rpc("is_admin");
      if (cancelled) return;
      setEmail(data.session.user.email ?? "");
      if (error) return setState("error");
      const assurance = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (cancelled) return;
      if (assurance.error) return setState("error");
      if (isAdmin && assurance.data.currentLevel === "aal2") return setState("ok");
      const membership = await sb.from("admin_users").select("user_id").eq("user_id",data.session.user.id).maybeSingle();
      if (!cancelled) setState(membership.error ? "error" : membership.data ? "mfa" : "not-admin");
    });

    const { data: sub } = sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") { setState("checking"); router.replace("/login"); }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [router]);

  async function signOut() {
    await unregisterPush().catch(() => undefined);
    await supabase().auth.signOut();
  }

  if (state === "checking") {
    return <p className="p-10 text-center text-muted">확인 중…</p>;
  }

  if (state === "mfa") return <AdminSecondFactor signOut={signOut} />;
  if (state === "error") return <main className="p-10 text-center">
    <p>권한을 확인하지 못했어요.</p>
    <Button onClick={() => window.location.reload()}>다시 확인</Button>
    <Button onClick={signOut}>로그아웃</Button>
  </main>;

  if (state === "not-admin") {
    return (
      <div className="mx-auto mt-24 max-w-md rounded-2xl border border-line bg-white p-8 text-center">
        <h1 className="text-xl font-bold">관리자 권한이 없어요</h1>
        <p className="mt-2 text-sm text-muted">
          {email} 계정은 관리자로 등록되어 있지 않아요.
          <br />
          관리자 등록은 데이터베이스에서만 할 수 있어요.
        </p>
        <Button className="mt-6" onClick={signOut}>
          다른 계정으로 로그인
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="border-b border-line bg-white md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <div className="flex items-center gap-2 px-5 py-4">
          <Image src="/brand/logo-header.png" alt="맘픽" width={64} height={36} preload />
          <span className="text-sm font-bold text-muted">관리자</span>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
          {MENU.map((m) => {
            const active = m.href === "/" ? pathname === "/" : pathname.startsWith(m.href);
            return (
              <Link
                key={m.href}
                href={m.href}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold ${
                  active ? "bg-brand-soft text-brand" : "text-foreground hover:bg-background"
                }`}>
                {m.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden px-5 py-4 text-xs text-muted md:block">
          <p className="truncate">{email}</p>
          <button onClick={signOut} className="mt-1 underline">
            로그아웃
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-5 md:p-8">{children}</main>
    </div>
  );
}
