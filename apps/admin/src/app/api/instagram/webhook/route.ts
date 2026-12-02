import { timingSafeEqual } from "node:crypto";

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
