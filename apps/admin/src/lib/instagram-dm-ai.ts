import type { DmPreviewMessage } from "@/lib/instagram-dm-preview";
import { DM_PREVIEW_ACCOUNT, DM_PREVIEW_TEXT_LIMIT } from "@/lib/instagram-dm-preview";

const prompt = `당신은 맘픽의 인스타그램 자동 상담입니다. 첫 DM은 맘픽 운영자가 직접 보낸 공동게시물 제안입니다. 그 DM과 앞선 대화를 참고해 마지막 보호자 메시지에 한국어 존댓말로 두 문장 이내로 답하세요.
아래 운영 안내만 사용하세요. 확인되지 않은 수락, 공유, 게시 완료를 안내하거나 약속하지 마세요. 안내에 없는 참여 조건, 혜택, 일정은 운영팀 확인이 필요하다고 답하세요.
주소, 전화번호, 아이 이름·건강 정보를 요청하지 마세요.

맘픽 안내
- 맘픽 인스타그램 아이디는 ${DM_PREVIEW_ACCOUNT} 입니다. 계정을 안내할 때 이 아이디를 정확히 적으세요.
- 피드나 릴스를 올리는 화면에서 ‘사람 태그하기’ → ‘공동 작업자 초대’를 선택하고 맘픽 인스타그램 아이디를 검색하면 초대할 수 있습니다.
- 스토리에서 맘픽 인스타그램 아이디를 언급하면 맘픽에 태그 알림이 전달됩니다.
- 초대 수락이나 스토리 공유가 완료되었는지 묻는 경우에는 ‘맘픽 운영팀에서 확인할게요.’라고 답하세요.
- 맘픽은 영유아 보호자를 위한 육아 웹 서비스입니다. 동네 탭에서 동네 소식과 비슷한 월령의 보호자 글을 볼 수 있습니다.
- https://app.mompik.com 에서 중고거래를 이용할 수 있습니다. 마켓 주문과 결제는 준비 중입니다.
- 살균 서비스와 회원 등급 혜택은 안내하거나 약속하지 마세요. 중고 안전결제로 실제 결제가 된다고 안내하지 마세요.
- 입점 신청을 묻는 경우 https://www.mompik.com/partners 주소와 ‘입점 신청하기’ 버튼을 안내하세요. 버튼을 누르면 판매자 센터에서 신청할 수 있습니다.`;

type ReplyResult = { reply: string } | { error: string; status: number };

export async function generateInstagramDmReply(messages: DmPreviewMessage[], apiKey: string): Promise<ReplyResult> {
  try {
    const result = await fetch("http://127.0.0.1:3815/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "mompik-dm-preview",
        messages: [{ role: "system", content: prompt }, ...messages],
        temperature: 0,
        max_tokens: 180,
      }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
    if (!result.ok) return { error: "로컬 AI가 답장을 만들지 못했어요. 다시 시도해 주세요.", status: 502 };

    const completion = (await result.json()) as { choices?: { message?: { content?: string } }[] };
    const reply = completion.choices?.[0]?.message?.content?.trim().slice(0, DM_PREVIEW_TEXT_LIMIT);
    if (!reply) return { error: "AI 답장이 비어 있어요. 다시 시도해 주세요.", status: 502 };

    return { reply };
  } catch {
    return { error: "로컬 AI가 준비되지 않았거나 응답이 늦어요. 잠시 뒤 다시 시도해 주세요.", status: 503 };
  }
}
