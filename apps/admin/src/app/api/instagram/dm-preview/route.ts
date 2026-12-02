import { createServerClient } from "@supabase/ssr";
import type { Database } from "@mompick/shared";
import { cookies } from "next/headers";

import { DM_PREVIEW_MESSAGE_LIMIT, DM_PREVIEW_TEXT_LIMIT, type DmPreviewMessage } from "@/lib/instagram-dm-preview";

const prompt = `당신은 맘픽의 인스타그램 자동 상담입니다. 앞선 대화를 참고해 마지막 질문에 한국어 존댓말로 두 문장 이내로 답하세요.
아래 운영 안내의 사실과 주소만 사용하세요. 안내에 없는 날짜, 심사 기간, 추가 절차는 운영팀 확인이 필요하다고 답하세요.
주소, 전화번호, 아이 이름·건강 정보를 요청하지 마세요.

맘픽 안내
- 맘픽은 영유아 보호자를 위한 육아 웹 서비스입니다. 동네 탭에서 동네 소식과 비슷한 월령의 보호자 글을 볼 수 있습니다.
- 구매자 웹은 https://app.mompik.com 입니다. 중고, 마켓, 울베베는 준비 중입니다.
- 입점 신청 방법을 묻는 첫 질문에는 https://www.mompik.com/partners 주소와 ‘입점 신청하기’ 버튼을 안내하세요. 버튼을 누르면 판매자 센터에서 신청할 수 있습니다. 운영팀은 제출된 신청서를 확인합니다.`;

export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (process.env.NODE_ENV !== "development" || !host || !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) {
    return new Response(null, { status: 404 });
  }

  const origin = request.headers.get("origin");
  if (origin && origin !== `http://${host}`) return failure("이 화면에서 테스트 요청을 보내 주세요.", 403);
  if (Number(request.headers.get("content-length")) > 32_768) return failure("테스트 DM이 너무 길어요.", 413);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) return failure("관리자 로그인 설정을 확인해 주세요.", 503);

  const cookieStore = await cookies();
  const supabase = createServerClient<Database>(supabaseUrl, publishableKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (items) => {
        for (const { name, value, options } of items) cookieStore.set(name, value, options);
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return failure("관리자 계정으로 로그인해 주세요.", 401);

  const { data: isAdmin, error: authError } = await supabase.rpc("is_admin");
  if (authError) return failure("관리자 권한을 확인하지 못했어요. 다시 시도해 주세요.", 503);
  if (!isAdmin) return failure("관리자만 DM을 테스트할 수 있어요.", 403);

  const body = await request.json().catch(() => null) as { messages?: unknown } | null;
  if (!validMessages(body?.messages)) return failure("테스트 DM 내용을 확인해 주세요.", 400);

  const previewKey = process.env.MOMPICK_DM_PREVIEW_KEY;
  if (!previewKey) return failure("로컬 AI를 실행한 뒤 다시 시도해 주세요.", 503);
  const messages = body.messages.map(({ role, content }) => ({ role, content }));

  try {
    const result = await fetch("http://127.0.0.1:3815/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${previewKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "mompik-dm-preview",
        messages: [{ role: "system", content: prompt }, ...messages],
        temperature: 0.2,
        max_tokens: 180,
      }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
    if (!result.ok) return failure("로컬 AI가 답장을 만들지 못했어요. 다시 시도해 주세요.", 502);

    const completion = (await result.json()) as { choices?: { message?: { content?: string } }[] };
    const reply = completion.choices?.[0]?.message?.content?.trim().slice(0, DM_PREVIEW_TEXT_LIMIT);
    if (!reply) return failure("AI 답장이 비어 있어요. 다시 시도해 주세요.", 502);

    return Response.json({ reply }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return failure("로컬 AI가 준비되지 않았거나 응답이 늦어요. 잠시 뒤 다시 시도해 주세요.", 503);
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
