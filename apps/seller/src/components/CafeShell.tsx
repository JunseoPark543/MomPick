"use client";

import type { KidsCafe } from "@mompick/shared";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui";
import { CafeContext, type CafeSeller } from "@/lib/cafe";
import { supabase } from "@/lib/supabase";

type Membership = { seller: (CafeSeller & { kind: string }) | null };

type View =
  | { kind: "checking" }
  | { kind: "error"; message: string }
  | { kind: "ready"; email: string; cafe: KidsCafe | null; seller: CafeSeller | null };

const MENU = [
  { href: "/my", label: "신청 현황" },
  { href: "/apply", label: "신청서" },
  { href: "/preview", label: "미리보기" },
] as const;

// 키즈카페 입점 화면의 문지기: 로그인 확인 → 내 키즈카페 신청서를 불러와 아래 화면에 나눠 준다
export default function CafeShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [view, setView] = useState<View>({ kind: "checking" });

  const load = useCallback(async () => {
    const sb = supabase();
    const { data } = await sb.auth.getSession();
    if (!data.session) {
      router.replace("/login");
      return;
    }
    const email = data.session.user.email ?? "";
    const { data: memberships, error } = await sb
      .from("seller_members")
      .select("seller:sellers(id, name, status, kind)")
      .eq("user_id", data.session.user.id)
      .returns<Membership[]>();
    if (error) return setView({ kind: "error", message: "신청서를 불러오지 못했어요. 잠시 후 다시 열어 주세요." });
    const found = (memberships ?? []).map((m) => m.seller).find((s) => s?.kind === "kids_cafe");
    if (!found) return setView({ kind: "ready", email, cafe: null, seller: null });

    const seller = { id: found.id, name: found.name, status: found.status };
    const { data: cafes, error: cafeError } = await sb
      .from("kids_cafes")
      .select("*")
      .eq("seller_id", seller.id)
      .order("created_at")
      .limit(1);
    if (cafeError) return setView({ kind: "error", message: "신청서를 불러오지 못했어요. 잠시 후 다시 열어 주세요." });
    setView({ kind: "ready", email, cafe: cafes?.[0] ?? null, seller });
  }, [router]);

  useEffect(() => {
    // 처음 한 번 불러온다 (불러오기가 끝난 뒤에 화면 상태를 바꾼다)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const { data: sub } = supabase().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") router.replace("/login");
    });
    return () => sub.subscription.unsubscribe();
  }, [load, router]);

  const signOut = () => supabase().auth.signOut();

  if (view.kind === "checking") return <p className="p-10 text-center text-muted">확인 중…</p>;
  if (view.kind === "error") {
    return (
      <div className="p-10 text-center">
        <p className="text-muted">{view.message}</p>
        <Button className="mt-4" onClick={() => load()}>
          다시 불러오기
        </Button>
      </div>
    );
  }

  const { email, cafe, seller } = view;

  return (
    <CafeContext.Provider value={{ email, cafe, seller, reload: load, signOut }}>
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 pt-3">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/brand/logo-header.png" alt="맘픽" width={64} height={36} preload />
            <span className="text-sm font-bold text-muted">키즈카페 입점</span>
          </Link>
          <button onClick={signOut} className="min-h-11 px-2 text-sm text-muted underline">
            로그아웃
          </button>
        </div>
        {cafe ? (
          <nav className="mx-auto flex max-w-3xl gap-1 overflow-x-auto px-3 pb-2 pt-1">
            {MENU.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-[15px] font-semibold ${
                    active ? "bg-brand-soft text-brand" : "text-foreground hover:bg-background"
                  }`}>
                  {item.label}
                </Link>
              );
            })}
          </nav>
        ) : (
          <div className="h-2" />
        )}
      </header>
      <main className="mx-auto w-full min-w-0 max-w-3xl flex-1 px-4 py-6 md:py-8">{children}</main>
      <footer className="mx-auto w-full max-w-3xl px-4 pb-8 text-xs text-muted">{email}</footer>
    </CafeContext.Provider>
  );
}
