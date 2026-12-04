import { handleInstagramWebhook } from "./handler.ts";

function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default ?? ""; } catch { return ""; }
}

// Meta signs requests; JWT authentication is intentionally not used for this endpoint.
Deno.serve((request) => handleInstagramWebhook(request, {
  appSecret: Deno.env.get("META_APP_SECRET") ?? "",
  accountId: Deno.env.get("META_INSTAGRAM_ACCOUNT_ID") ?? "",
  metaToken: Deno.env.get("META_INSTAGRAM_ACCESS_TOKEN") ?? "",
  geminiKey: Deno.env.get("GEMINI_API_KEY") ?? "",
  model: Deno.env.get("GEMINI_MODEL") ?? "",
  instructions: Deno.env.get("MOMPICK_DM_INSTRUCTIONS") ?? "",
  supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "",
  serviceKey: serviceKey(),
}));
