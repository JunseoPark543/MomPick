import { cleanAnalysisJpeg } from "../_shared/checked-jpeg.ts";
import { handlePhotoAnalysis, type AnalysisMetric } from "./handler.ts";

function publishableKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
    if (typeof keys.default === "string" && keys.default) return keys.default;
  } catch { /* Local CLI versions can supply only the legacy public key. */ }
  return Deno.env.get("SUPABASE_ANON_KEY") ?? "";
}

const model = Deno.env.get("USED_PHOTO_AI_MODEL") ?? "gemini-3.5-flash-lite";
function price(key: string) {
  const raw = Deno.env.get(key)?.trim();
  if (!raw) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}
async function measure(metric: AnalysisMetric) {
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  if (typeof keys.default === "string" && keys.default) key = keys.default;
  if (!key) return;
  const inputPrice = price("USED_AI_INPUT_USD_PER_MILLION");
  const outputPrice = price("USED_AI_OUTPUT_USD_PER_MILLION");
  const cost = inputPrice !== null && outputPrice !== null && metric.input != null && metric.output != null
    ? (metric.input * inputPrice + metric.output * outputPrice) / 1_000_000 : undefined;
  await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/record_used_analysis_metric", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(2000),
    headers: { apikey: key, ...(key.startsWith("eyJ") && { authorization: "Bearer " + key }), "content-type": "application/json" },
    body: JSON.stringify({ p_model: model, p_ok: metric.ok, p_latency: metric.latency, p_input: metric.input, p_output: metric.output, p_cost: cost }),
  });
}

Deno.serve((request) => handlePhotoAnalysis(request, {
  cleanPhoto: cleanAnalysisJpeg,
  enabled: Deno.env.get("USED_PHOTO_AI_ENABLED") === "true",
  geminiKey: Deno.env.get("GEMINI_API_KEY") ?? "",
  model, measure,
  supabaseUrl: Deno.env.get("SUPABASE_URL") ?? "",
  publishableKey: publishableKey(),
}));
