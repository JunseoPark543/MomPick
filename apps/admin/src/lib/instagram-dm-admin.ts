import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError, isAuthSessionMissingError } from "@supabase/supabase-js";
import type { Database } from "@mompick/shared";
import { cookies } from "next/headers";

export async function instagramDmAdminError(): Promise<{ error: string; status: number } | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) return { error: "관리자 로그인 설정을 확인해 주세요.", status: 503 };

  const cookieStore = await cookies();
  const supabase = createServerClient<Database>(supabaseUrl, publishableKey, {
    cookieOptions: { sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (items) => {
        for (const { name, value, options } of items) cookieStore.set(name, value, options);
      },
    },
  });
  let result = await supabase.auth.getUser();
  if (result.error && !isAuthSessionMissingError(result.error)) {
    console.warn("관리자 로그인 확인 실패:", { name: result.error.name, status: result.error.status });
  }
  if (result.error && isAuthRetryableFetchError(result.error)) {
    result = await supabase.auth.getUser();
  }
  if (result.error && !isAuthSessionMissingError(result.error)) {
    if (isAuthRetryableFetchError(result.error) || !result.error.status || result.error.status >= 500) {
      return { error: "관리자 로그인 확인이 지연되고 있어요. 잠시 후 다시 시도해 주세요.", status: 503 };
    }
  }
  if (!result.data.user) return { error: "관리자 계정으로 로그인해 주세요.", status: 401 };

  const { data: isAdmin, error } = await supabase.rpc("is_admin");
  if (error) return { error: "관리자 권한을 확인하지 못했어요. 다시 시도해 주세요.", status: 503 };
  if (!isAdmin) return { error: "관리자만 DM을 테스트할 수 있어요.", status: 403 };
  return null;
}
