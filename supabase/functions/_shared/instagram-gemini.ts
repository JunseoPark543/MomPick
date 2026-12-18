export type GeminiMessage = { role: "user" | "assistant"; content: string };

const instructions = `당신은 맘픽의 인스타그램 자동 상담입니다. 앞선 대화를 참고해 마지막 메시지에 자연스러운 한국어 존댓말로 답하세요.
확인되지 않은 초대 수락, 공유, 게시 완료를 안내하거나 약속하지 마세요. 안내에 없는 참여 조건, 혜택, 일정은 운영팀 확인이 필요하다고 답하세요.
주소, 전화번호, 아이 이름이나 건강 정보를 요청하지 마세요.

맘픽 안내:
- 맘픽 인스타그램 아이디는 @mompik_2026 입니다.
- 피드나 릴스를 올리는 화면에서 '사람 태그하기' → '공동 작업자 초대'를 선택하고 맘픽 아이디를 검색하면 초대할 수 있습니다.
- 스토리에서 맘픽 아이디를 언급하면 맘픽에 태그 알림이 전달됩니다.
- 초대 수락이나 스토리 공유가 완료되었는지 묻는 경우에는 운영팀에서 확인한다고 답하세요.
- 맘픽은 영유아 보호자를 위한 육아 웹 서비스입니다. https://app.mompik.com 에서 동네 커뮤니티와 중고거래를 이용할 수 있습니다. 마켓 주문과 결제는 준비 중입니다.
- 살균 서비스와 회원 등급 혜택은 안내하거나 약속하지 마세요. 중고 안전결제로 실제 결제가 된다고 안내하지 마세요.
- 입점 신청 안내는 https://www.mompik.com/partners 입니다.`;

/** The caller decides where the API key and model are configured; this never logs messages or keys. */
export async function generateGeminiReply(messages: GeminiMessage[], apiKey: string, model: string, customInstructions?: string): Promise<string> {
  if (!apiKey || !/^[a-zA-Z0-9._-]+$/.test(model) || !messages.length) throw new Error("Gemini 설정을 확인해 주세요.");
  const contents = messages.slice(-20).map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content.slice(0, 4000) }],
  }));
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: [customInstructions, instructions].filter(Boolean).join("\n\n") }] }, contents }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Gemini 요청 실패 (${response.status})`);
  const result = await response.json() as { candidates?: { content?: { parts?: { text?: unknown; thought?: boolean }[] } }[] };
  const text = result.candidates?.[0]?.content?.parts?.map((part) => !part.thought && typeof part.text === "string" ? part.text : "").join("").trim();
  if (!text) throw new Error("Gemini 답장이 비어 있어요.");
  return text;
}
