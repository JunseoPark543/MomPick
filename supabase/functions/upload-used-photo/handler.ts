import { cleanJpeg } from "../_shared/checked-jpeg.ts";

const max = 5 * 1024 * 1024;
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, x-client-info, content-type, x-retry-count, traceparent, tracestate, baggage",
  "cache-control": "no-store",
};

function reply(status: number, path?: string) {
  return Response.json(path ? { path } : { error: "사진을 올리지 못했어요. 다른 사진으로 다시 시도해 주세요." },
    { status, headers: cors });
}

async function readLimited(request: Request) {
  if (!request.body || Number(request.headers.get("content-length")) > max) return null;
  const reader = request.body.getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.length;
      if (total > max) {
        await reader.cancel();
        return null;
      }
      parts.push(next.value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const part of parts) {
      bytes.set(part, offset);
      offset += part.length;
    }
    return bytes;
  } finally {
    reader.releaseLock();
  }
}

type Config = { url: string; publicKey: string; storageKey: string };
export async function upload(request: Request, config: Config, send: typeof fetch = fetch) {
  if (request.method === "OPTIONS") return new Response(null, { headers: cors });
  if (request.method !== "POST") return reply(405);
  if (!config.url || !config.publicKey || !config.storageKey) return reply(503);
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer \S+$/i.test(authorization)) return reply(401);
  if (request.headers.get("content-type")?.split(";")[0] !== "image/jpeg") return reply(415);
  try {
    const auth = await send(config.url + "/auth/v1/user", {
      headers: { authorization, apikey: config.publicKey }, redirect: "error", signal: AbortSignal.timeout(8000),
    });
    if (!auth.ok) return reply(auth.status >= 500 ? 503 : 401);
    const member = await auth.json();
    if (member?.is_anonymous || typeof member?.id !== "string" ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(member.id)) return reply(401);
    const bytes = await readLimited(request);
    if (!bytes) return reply(413);
    const jpeg = cleanJpeg(bytes, max);
    if (!jpeg) return reply(400);
    // 폴더·파일명·권한은 서버가 결정한다. 요청한 파일 이름, 경로, 메타데이터를 사용하지 않는다.
    const path = member.id + "/" + crypto.randomUUID() + ".jpg";
    const saved = await send(config.url + "/storage/v1/object/used-images/" + path, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(15000),
      headers: {
        apikey: config.storageKey, "content-type": "image/jpeg", "x-upsert": "false",
        ...(config.storageKey.startsWith("eyJ") ? { authorization: "Bearer " + config.storageKey } : {}),
      },
      body: new Uint8Array(jpeg),
    });
    await saved.body?.cancel();
    return saved.ok ? reply(200, path) : reply(502);
  } catch {
    return reply(503);
  }
}
