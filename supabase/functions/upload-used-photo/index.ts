import { upload } from "./handler.ts";

function key(current: string, legacy: string) {
  try {
    const keys = JSON.parse(Deno.env.get(current) || "{}");
    if (typeof keys.default === "string" && keys.default) return keys.default;
  } catch { /* 구버전 로컬 CLI 지원 */ }
  return Deno.env.get(legacy) ?? "";
}

Deno.serve(request => upload(request, {
  url: Deno.env.get("SUPABASE_URL") ?? "",
  publicKey: key("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY"),
  storageKey: key("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"),
}));
