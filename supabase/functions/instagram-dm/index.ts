import { db, handleInstagramWebhook, type Config } from "./handler.ts";
import { createAlerts } from "./alerts.ts";

function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try { return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default ?? ""; } catch { return ""; }
}

function publishableKey(): string {
  try {
    const key = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default;
    if (typeof key === "string" && key) return key;
  } catch { /* fall back to the legacy public key */ }
  return Deno.env.get("SUPABASE_ANON_KEY") ?? "";
}

// The webhook and scheduler verify signatures. /reply-now verifies the admin JWT separately.
Deno.serve(async (request) => {
  const config: Config = {
    appSecret: Deno.env.get("META_APP_SECRET") ?? "",
    accountId: Deno.env.get("META_INSTAGRAM_ACCOUNT_ID") ?? "",
    metaToken: Deno.env.get("META_INSTAGRAM_ACCESS_TOKEN") ?? "",
    geminiKey: Deno.env.get("GEMINI_API_KEY") ?? "",
    supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "",
    serviceKey: serviceKey(),
    publishableKey: publishableKey(),
  };
  const alerts = createAlerts((...args) => db(config, ...args), {
    token: Deno.env.get("INSTAGRAM_TELEGRAM_BOT_TOKEN") ?? "",
    chat: Deno.env.get("INSTAGRAM_TELEGRAM_CHAT_ID") ?? "",
    publicKey: Deno.env.get("INSTAGRAM_PUSH_PUBLIC_KEY") ?? "",
    privateKey: Deno.env.get("INSTAGRAM_PUSH_PRIVATE_KEY") ?? "",
  });
  const result = await handleInstagramWebhook(request, { ...config, alerts });
  // Alert errors must never make Meta retry a webhook or trigger another Instagram send.
  const runtime = (globalThis as typeof globalThis & { EdgeRuntime?: { waitUntil: (p: Promise<void>) => void } }).EdgeRuntime;
  if (runtime) runtime.waitUntil(alerts.flush());
  else await alerts.flush();
  return result;
});
