import { instagramDmAdminError } from "@/lib/instagram-dm-admin";
import { findTestConversation, getConversationMessages } from "@/lib/instagram-dm-meta";
import { checkInstagramDmTest } from "@/lib/instagram-dm-test";
import { getActiveTestRun, startTestRun, stopTestRun } from "@/lib/instagram-dm-test-store";

async function authorize(request: Request): Promise<Response | null> {
  const host = request.headers.get("host");
  if (process.env.NODE_ENV !== "development" || !host || !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) {
    return new Response(null, { status: 404 });
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== `http://${host}`) return failure("이 화면에서 테스트 요청을 보내 주세요.", 403);

  const error = await instagramDmAdminError();
  return error ? failure(error.error, error.status) : null;
}

export async function GET(request: Request) {
  const denied = await authorize(request);
  if (denied) return denied;

  const run = getActiveTestRun();
  return json({ run: run ? { id: run.id, username: run.username } : null });
}

export async function POST(request: Request) {
  const denied = await authorize(request);
  if (denied) return denied;
  if (Number(request.headers.get("content-length")) > 8192) return failure("테스트 요청이 너무 길어요.", 413);

  const body = await request.json().catch(() => null) as { action?: unknown; username?: unknown; runId?: unknown } | null;
  if (body?.action === "start") {
    const token = process.env.META_INSTAGRAM_TEST_ACCESS_TOKEN;
    if (!token) {
      return failure("인스타그램 연결 설정을 확인해 주세요.", 503);
    }
    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) return failure("Gemini 연결 설정을 확인해 주세요.", 503);
    const username = typeof body.username === "string" ? body.username.trim().replace(/^@/, "").toLowerCase() : "";
    if (!/^[a-z0-9._]{1,30}$/.test(username) || username === "mompik_2026") {
      return failure("시험할 보조 인스타그램 계정의 아이디를 입력해 주세요.", 400);
    }
    try {
      const conversation = await findTestConversation(token, username);
      const existingMessages = conversation ? await getConversationMessages(token, conversation.conversationId) : [];
      const run = startTestRun(username, conversation, existingMessages.map((message) => message.id).filter(Boolean));
      return json({ run: { id: run.id, username: run.username } });
    } catch {
      return failure("인스타그램 연결을 확인하지 못했어요. 계정과 인터넷 상태를 확인해 주세요.", 502);
    }
  }

  const run = getActiveTestRun();
  if (!run || typeof body?.runId !== "string" || body.runId !== run.id) return json({ status: "stopped" });
  if (body.action === "stop") {
    stopTestRun(run.id);
    return json({ status: "stopped" });
  }
  if (body.action !== "check") return failure("테스트 요청을 확인해 주세요.", 400);

  const token = process.env.META_INSTAGRAM_TEST_ACCESS_TOKEN;
  if (!token) return failure("인스타그램 연결 설정을 확인해 주세요.", 503);
  const geminiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!geminiKey || !model) return failure("Gemini 연결 설정을 확인해 주세요.", 503);
  try {
    return json(await checkInstagramDmTest(token, geminiKey, model));
  } catch {
    return failure("인스타그램 대화를 확인하지 못했어요. 계정 연결과 인터넷 상태를 확인해 주세요.", 502);
  }
}

function json(body: unknown) {
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}

function failure(error: string, status: number) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}
