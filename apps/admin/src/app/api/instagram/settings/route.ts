import { instagramDmAdminError } from "@/lib/instagram-dm-admin";
import { readLocalAutoReplyEnabled, readLocalDmSettings, saveLocalDmSettings, setLocalAutoReplyEnabled } from "@/lib/instagram-dm-local-settings";
import { hasDmInstructions, validDmSettings } from "@/lib/instagram-dm-settings";

async function authorize(request: Request): Promise<Response | null> {
  const host = request.headers.get("host");
  if (process.env.NODE_ENV !== "development" || !host || !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) return new Response(null, { status: 404 });
  const origin = request.headers.get("origin");
  if (origin && origin !== `http://${host}`) return Response.json({ error: "이 화면에서 설정해 주세요." }, { status: 403 });
  const error = await instagramDmAdminError();
  return error ? Response.json(error, { status: error.status }) : null;
}
export async function GET(request: Request) {
  const denied = await authorize(request);
  if (denied) return denied;
  return Response.json({ settings: readLocalDmSettings(), enabled: readLocalAutoReplyEnabled() }, { headers: { "Cache-Control": "no-store" } });
}
export async function PATCH(request: Request) {
  const denied = await authorize(request);
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > 8192) return Response.json({ error: "요청이 너무 길어요." }, { status: 413 });
  const body = await request.json().catch(() => null) as { enabled?: unknown } | null;
  if (typeof body?.enabled !== "boolean") return Response.json({ error: "설정 상태를 확인해 주세요." }, { status: 400 });
  const current = readLocalDmSettings();
  if (body.enabled && (!current || !hasDmInstructions(current))) return Response.json({ error: "먼저 자동 답장 설정을 저장해 주세요." }, { status: 409 });
  setLocalAutoReplyEnabled(body.enabled);
  return Response.json({ enabled: body.enabled }, { headers: { "Cache-Control": "no-store" } });
}
export async function PUT(request: Request) {
  const denied = await authorize(request);
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > 65536) return Response.json({ error: "설정이 너무 길어요." }, { status: 413 });
  const settings: unknown = await request.json().catch(() => null);
  if (!validDmSettings(settings)) return Response.json({ error: "말투 또는 안내 내용을 입력해 주세요. 각 항목은 8,000자까지 입력할 수 있어요." }, { status: 400 });
  saveLocalDmSettings({ tone: settings.tone.trim(), guidance: settings.guidance.trim(), model: settings.model });
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
