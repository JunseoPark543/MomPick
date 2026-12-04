import { createHmac, timingSafeEqual } from "node:crypto";
import { instagramIncomingTexts } from "@/lib/instagram-webhook-events";

export function GET(request: Request) {
  const expectedToken = process.env.META_INSTAGRAM_WEBHOOK_VERIFY_TOKEN;
  if (!expectedToken) {
    return new Response(null, { status: 503 });
  }

  const params = new URL(request.url).searchParams;
  const suppliedToken = params.get("hub.verify_token");
  const challenge = params.get("hub.challenge");
  if (params.get("hub.mode") !== "subscribe" || !suppliedToken || challenge === null) {
    return new Response(null, { status: 403 });
  }

  const expectedBytes = Buffer.from(expectedToken);
  const suppliedBytes = Buffer.from(suppliedToken);
  if (expectedBytes.length !== suppliedBytes.length || !timingSafeEqual(expectedBytes, suppliedBytes)) {
    return new Response(null, { status: 403 });
  }

  return new Response(challenge, {
    headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const development = process.env.NODE_ENV === "development";
  if (!development && process.env.INSTAGRAM_AUTO_REPLY_ENABLED !== "true") return new Response(null, { status: 404 });
  const secret = process.env.META_APP_SECRET;
  if (!secret) return new Response(null, { status: 503 });
  const signature = request.headers.get("x-hub-signature-256");
  if (!signature || !/^sha256=[0-9a-f]{64}$/i.test(signature)) return new Response(null, { status: 403 });
  const payload = Buffer.from(await request.arrayBuffer());
  if (payload.length > 1024 * 1024) return new Response(null, { status: 413 });
  const expected = createHmac("sha256", secret).update(payload).digest();
  const supplied = Buffer.from(signature.slice(7), "hex");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return new Response(null, { status: 403 });
  if (!development) {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl) return new Response(null, { status: 503 });
    try {
      const result = await fetch(`${supabaseUrl}/functions/v1/instagram-dm`, {
        method: "POST", headers: { "Content-Type": "application/json", "x-hub-signature-256": signature },
        body: payload, signal: AbortSignal.timeout(55_000), cache: "no-store",
      });
      return new Response(null, { status: result.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
    } catch {
      return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
    }
  }
  try {
    const event: unknown = JSON.parse(payload.toString("utf8"));
    const count = instagramIncomingTexts(event, process.env.META_INSTAGRAM_ACCOUNT_ID ?? "").length;
    console.info("Instagram webhook 수신 확인:", { incomingTextCount: count });
  } catch {
    return new Response(null, { status: 400 });
  }
  return new Response("EVENT_RECEIVED", { headers: { "Cache-Control": "no-store" } });
}
