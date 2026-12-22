import { cleanAnalysisJpeg } from "../_shared/checked-jpeg.ts";
import { handleAgent } from "./handler.ts";

function publishableKey() {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default) return keys.default;
  } catch { /* 이전 로컬 CLI와의 호환 */ }
  return Deno.env.get("SUPABASE_ANON_KEY") ?? "";
}

Deno.serve((request) => handleAgent(request, {
  cleanPhoto: cleanAnalysisJpeg,
  enabled: Deno.env.get("ULBEBE_CHAT_ENABLED") !== "false",
  supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "",
  publishableKey: publishableKey(),
  geminiKey: Deno.env.get("GEMINI_API_KEY") ?? "",
  model: Deno.env.get("ULBEBE_CHAT_MODEL") ?? "gemini-3.5-flash-lite",
}));
