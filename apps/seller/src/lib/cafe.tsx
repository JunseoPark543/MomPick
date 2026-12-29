"use client";

import type { KidsCafe } from "@mompick/shared";
import { createContext, useContext } from "react";

export type CafeSeller = { id: string; name: string; status: string };

export type CurrentCafe = {
  email: string;
  // 아직 신청서를 시작하지 않았으면 null
  cafe: KidsCafe | null;
  seller: CafeSeller | null;
  reload: () => Promise<void>;
  signOut: () => void;
};

// 지금 로그인한 담당자의 키즈카페 신청서 (CafeShell 이 채운다)
export const CafeContext = createContext<CurrentCafe | null>(null);

export function useCafe(): CurrentCafe {
  const value = useContext(CafeContext);
  if (!value) throw new Error("useCafe 는 CafeShell 안에서만 쓸 수 있어요.");
  return value;
}

// 업체가 고칠 수 있는 단계: 작성 중·검토 중 (공개 후 수정은 운영팀에 요청)
export function isEditable(cafe: KidsCafe | null): cafe is KidsCafe {
  return !!cafe && (cafe.status === "draft" || cafe.status === "submitted");
}

// DB 오류 문구: 서버가 안내 문구를 보낸 경우(P0001)만 그대로 보여 준다
export function friendlyError(error: { code?: string; message: string } | null, fallback: string): string {
  if (!error) return "";
  return error.code === "P0001" ? error.message : fallback;
}
