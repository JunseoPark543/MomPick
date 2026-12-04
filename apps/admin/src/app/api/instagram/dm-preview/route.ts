import { instagramDmAdminError } from "@/lib/instagram-dm-admin";
import { generateGeminiReply } from "@/lib/instagram-gemini";
import { readLocalDmSettings } from "@/lib/instagram-dm-local-settings";
import { DEFAULT_DM_MODEL, formatDmInstructions, hasDmInstructions } from "@/lib/instagram-dm-settings";
import {
  DM_PREVIEW_MESSAGE_LIMIT,
  DM_PREVIEW_OUTREACH,
  DM_PREVIEW_TEXT_LIMIT,
  type DmPreviewMessage,
} from "@/lib/instagram-dm-preview";

export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (process.env.NODE_ENV !== "development" || !host || !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) {
    return new Response(null, { status: 404 });
  }

  const origin = request.headers.get("origin");
  if (origin && origin !== `http://${host}`) return failure("이 화면에서 테스트 요청을 보내 주세요.", 403);
  if (Number(request.headers.get("content-length")) > 32_768) return failure("테스트 DM이 너무 길어요.", 413);

  const authError = await instagramDmAdminError();
  if (authError) return failure(authError.error, authError.status);

  const body = await request.json().catch(() => null) as { messages?: unknown } | null;
  if (!validMessages(body?.messages)) return failure("테스트 DM 내용을 확인해 주세요.", 400);

  const previewKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL ?? DEFAULT_DM_MODEL;
  if (!previewKey || !model) return failure("Gemini 설정을 확인해 주세요.", 503);
  const messages = body.messages.map(({ role, content }) => ({ role, content }));

  try {
    const settings = readLocalDmSettings();
    const reply = await generateGeminiReply([DM_PREVIEW_OUTREACH, ...messages], previewKey, settings?.model ?? model, settings && hasDmInstructions(settings) ? formatDmInstructions(settings) : undefined);
    return Response.json({ reply }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return failure("Gemini 답장을 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.", 502);
  }
}

function validMessages(value: unknown): value is DmPreviewMessage[] {
  if (!Array.isArray(value) || !value.length || value.length > DM_PREVIEW_MESSAGE_LIMIT || value.length % 2 === 0) return false;

  return value.every((item, index) =>
    item && typeof item === "object" && item.role === (index % 2 === 0 ? "user" : "assistant") &&
    typeof item.content === "string" && item.content.trim().length > 0 && item.content.length <= DM_PREVIEW_TEXT_LIMIT,
  );
}

function failure(error: string, status: number) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}
