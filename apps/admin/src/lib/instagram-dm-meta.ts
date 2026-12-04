const GRAPH_API = "https://graph.facebook.com/v27.0";
const MOMPICK_USERNAME = "mompik_2026";

type GraphPage<T> = {
  data: T[];
  paging?: { next?: string; cursors?: { after?: string } };
};

type InstagramAccount = { id: string; username: string };
type InstagramParticipant = { id: string; username?: string };
type InstagramConversation = {
  id: string;
  participants?: { data?: InstagramParticipant[] };
};

export type InstagramMessage = {
  id: string;
  created_time: string;
  from?: InstagramParticipant;
  message?: string;
};

export type TestConversation = {
  accountId: string;
  conversationId: string;
  participantId: string;
  username: string;
};

async function graphRequest<T>(path: string, token: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`${GRAPH_API}/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error("인스타그램 대화를 불러오지 못했어요. 계정 연결과 권한을 확인해 주세요.");
  return response.json() as Promise<T>;
}

export async function findTestConversation(token: string, username: string): Promise<TestConversation | null> {
  const accountPage = await graphRequest<GraphPage<InstagramAccount>>("me/assigned_instagram_accounts", token, {
    fields: "id,username",
  });
  const account = accountPage.data.find((item) => item.username.toLowerCase() === MOMPICK_USERNAME);
  if (!account) throw new Error("연결된 맘픽 인스타그램 계정을 찾지 못했어요.");

  let after: string | undefined;
  const seenCursors = new Set<string>();
  do {
    const params: Record<string, string> = {
      platform: "instagram",
      fields: "id,participants",
      limit: "100",
    };
    if (after) params.after = after;

    const page = await graphRequest<GraphPage<InstagramConversation>>(`${account.id}/conversations`, token, params);
    for (const conversation of page.data) {
      const participant = conversation.participants?.data?.find((item) => item.username?.toLowerCase() === username);
      if (participant) {
        return { accountId: account.id, conversationId: conversation.id, participantId: participant.id, username };
      }
    }

    const nextAfter = page.paging?.next ? page.paging.cursors?.after : undefined;
    if (page.paging?.next && (!nextAfter || seenCursors.has(nextAfter))) {
      throw new Error("인스타그램 대화 목록을 계속 읽지 못했어요.");
    }
    if (nextAfter) seenCursors.add(nextAfter);
    after = nextAfter;
  } while (after);

  return null;
}

export async function getConversationMessages(token: string, conversationId: string): Promise<InstagramMessage[]> {
  const result = await graphRequest<{ messages?: { data?: InstagramMessage[] } }>(encodeURIComponent(conversationId), token, {
    fields: "messages.limit(20){id,from,created_time,message}",
  });
  return result.messages?.data ?? [];
}

export function limitInstagramMessage(text: string): string {
  let result = "";
  let bytes = 0;
  for (const character of text) {
    const size = Buffer.byteLength(character, "utf8");
    if (bytes + size > 1000) break;
    result += character;
    bytes += size;
  }
  return result.trimEnd();
}

export async function sendInstagramDm(token: string, accountId: string, participantId: string, text: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${GRAPH_API}/${encodeURIComponent(accountId)}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ recipient: { id: participantId }, message: { text } }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    console.error("Instagram DM 전송 요청 실패:", error instanceof Error ? error.name : "UnknownError");
    throw error;
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { code?: number; error_subcode?: number } } | null;
    console.error("Instagram DM 전송 거절:", { status: response.status, code: body?.error?.code, subcode: body?.error?.error_subcode });
    throw new Error("인스타그램에서 답장 전송을 완료하지 못했어요.");
  }
  const result = (await response.json()) as { message_id?: string };
  if (!result.message_id) throw new Error("인스타그램의 답장 전송 결과를 확인하지 못했어요.");
}
