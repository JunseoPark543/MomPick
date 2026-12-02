"use client";

import { useEffect, useRef, useState } from "react";

import { Badge, Button, Card, ErrorText, PageTitle } from "@/components/ui";
import DmLiveTest from "./DmLiveTest";
import {
  DM_PREVIEW_ACCOUNT,
  DM_PREVIEW_MESSAGE_LIMIT,
  DM_PREVIEW_OUTREACH,
  DM_PREVIEW_TEXT_LIMIT,
  type DmPreviewMessage,
} from "@/lib/instagram-dm-preview";

const sampleMessage = "공동 작업자로 초대하려면 어디를 눌러야 해요?";

export default function InstagramDmPreview() {
  const [messages, setMessages] = useState<DmPreviewMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const conversation = useRef<HTMLDivElement>(null);
  const sending = useRef(false);

  useEffect(() => {
    const panel = conversation.current;
    if (panel) panel.scrollTop = panel.scrollHeight;
  }, [messages, pending]);

  async function send(message: string) {
    const content = message.trim();
    if (sending.current || !content) return;

    const next: DmPreviewMessage[] = [...messages, { role: "user", content }];
    sending.current = true;
    setDraft(content);
    setPending(content);
    setError("");

    try {
      const response = await fetch("/api/instagram/dm-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-DM_PREVIEW_MESSAGE_LIMIT) }),
      });
      const result = (await response.json().catch(() => null)) as { reply?: string; error?: string } | null;
      if (!response.ok || !result?.reply) {
        setError(result?.error ?? "답장을 만들지 못했어요. 다시 시도해 주세요.");
        return;
      }

      setMessages([...next, { role: "assistant", content: result.reply }]);
      setDraft("");
    } catch {
      setError("테스트 서버에 연결하지 못했어요. 다시 시도해 주세요.");
    } finally {
      sending.current = false;
      setPending("");
    }
  }

  function reset() {
    setMessages([]);
    setDraft("");
    setError("");
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="인스타그램 DM" description={DM_PREVIEW_ACCOUNT} right={<Badge tone="brand">로컬 테스트</Badge>} />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">AI 자동 답장 테스트</h2>
            <p className="mt-1 text-sm text-muted">맘픽이 먼저 보낸 예시 DM에 보호자가 답하면 이 PC의 AI가 대화를 이어가요.</p>
          </div>
          <Button type="button" disabled={!!pending || (!messages.length && !draft)} onClick={reset}>
            대화 초기화
          </Button>
        </div>

        <div ref={conversation} role="log" aria-label="테스트 DM 대화" className="max-h-[48vh] min-h-48 overflow-y-auto rounded-xl bg-background p-4">
          <ol className="space-y-4">
            <MessageBubble message={DM_PREVIEW_OUTREACH} label="맘픽이 직접 보낸 예시 DM" />
            {messages.map((message, index) => <MessageBubble key={index} message={message} />)}
            {pending ? <MessageBubble message={{ role: "user", content: pending }} /> : null}
          </ol>
          {!messages.length && !pending ? (
            <div className="mt-4 flex justify-center">
              <Button type="button" onClick={() => void send(sampleMessage)}>공동게시물 문의로 테스트</Button>
            </div>
          ) : null}
        </div>

        {pending ? <p role="status" className="text-sm text-muted">AI가 답장을 작성하고 있어요…</p> : null}
        {error ? <div role="alert"><ErrorText>{error}</ErrorText></div> : null}

        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send(draft);
          }}>
          <label htmlFor="dm-preview-message" className="text-sm font-semibold">보호자의 테스트 답장</label>
          <textarea
            id="dm-preview-message"
            rows={2}
            value={draft}
            disabled={!!pending}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={DM_PREVIEW_TEXT_LIMIT}
            className="block w-full resize-y rounded-xl border border-line bg-white px-3 py-2 text-sm"
            placeholder="예를 들어 ‘어느 계정을 검색하면 돼요?’"
          />
          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="md" disabled={!!pending || !draft.trim()}>
              테스트 DM 보내기
            </Button>
          </div>
        </form>
      </Card>
      <DmLiveTest />
    </div>
  );
}

function MessageBubble({ message, label }: { message: DmPreviewMessage; label?: string }) {
  const fromParent = message.role === "user";

  return (
    <li className={`flex ${fromParent ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[88%] rounded-2xl px-4 py-2.5 ${fromParent ? "bg-brand-soft" : "border border-line bg-white"}`}>
        <p className="mb-1 text-xs font-semibold text-muted">{label ?? (fromParent ? "보호자" : "맘픽 자동 상담")}</p>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.content}</p>
      </div>
    </li>
  );
}
