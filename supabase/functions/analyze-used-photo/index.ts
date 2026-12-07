import { handlePhotoAnalysis } from "./handler.ts";

function publishableKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default) return keys.default;
  } catch { /* Local CLI versions can supply only the legacy public key. */ }
  return Deno.env.get("SUPABASE_ANON_KEY") ?? "";
}

Deno.serve((request) => handlePhotoAnalysis(request, {
  enabled: Deno.env.get("USED_PHOTO_AI_ENABLED") === "true",
  geminiKey: Deno.env.get("GEMINI_API_KEY") ?? "",
  model: Deno.env.get("USED_PHOTO_AI_MODEL") ?? "gemini-3.5-flash-lite",
  supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "",
  publishableKey: publishableKey(),
}));
