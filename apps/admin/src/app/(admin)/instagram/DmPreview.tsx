"use client";

import { useEffect, useRef, useState } from "react";

import { Badge, Button, Card, ErrorText, PageTitle } from "@/components/ui";
import { DM_PREVIEW_MESSAGE_LIMIT, DM_PREVIEW_TEXT_LIMIT, type DmPreviewMessage } from "@/lib/instagram-dm-preview";

const sampleMessage = "맘픽에 입점하고 싶은데 어떻게 신청하나요?";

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
      <PageTitle title="인스타그램 DM" description="@mompik_2026 · Meta 연결 준비 중" right={<Badge tone="brand">로컬 테스트</Badge>} />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">AI 자동 답장 테스트</h2>
            <p className="mt-1 text-sm text-muted">테스트용 고객 DM을 보내면 이 PC의 AI가 앞선 대화를 참고해 답장해요.</p>
          </div>
          <Button type="button" disabled={!!pending || (!messages.length && !draft)} onClick={reset}>
            대화 초기화
          </Button>
        </div>

        <div ref={conversation} role="log" aria-label="테스트 DM 대화" className="max-h-[48vh] min-h-48 overflow-y-auto rounded-xl bg-background p-4">
          {messages.length || pending ? (
            <ol className="space-y-4">
              {messages.map((message, index) => <MessageBubble key={index} message={message} />)}
              {pending ? <MessageBubble message={{ role: "user", content: pending }} /> : null}
            </ol>
          ) : (
            <div className="flex min-h-40 flex-col items-center justify-center gap-3 text-center text-sm text-muted">
              <p>예시로 시작하거나 아래에 고객 문의를 적어 보세요.</p>
              <Button type="button" onClick={() => void send(sampleMessage)}>입점 문의로 시작</Button>
            </div>
          )}
        </div>

        {pending ? <p role="status" className="text-sm text-muted">AI가 답장을 작성하고 있어요…</p> : null}
        {error ? <div role="alert"><ErrorText>{error}</ErrorText></div> : null}

        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send(draft);
          }}>
          <label htmlFor="dm-preview-message" className="text-sm font-semibold">고객의 테스트 DM</label>
          <textarea
            id="dm-preview-message"
            rows={2}
            value={draft}
            disabled={!!pending}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={DM_PREVIEW_TEXT_LIMIT}
            className="block w-full resize-y rounded-xl border border-line bg-white px-3 py-2 text-sm"
            placeholder="예를 들어 ‘그럼 심사는 어떻게 진행되나요?’"
          />
          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="md" disabled={!!pending || !draft.trim()}>
              테스트 DM 보내기
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function MessageBubble({ message }: { message: DmPreviewMessage }) {
  const fromCustomer = message.role === "user";

  return (
    <li className={`flex ${fromCustomer ? "justify-end" : "justify-start"}`}>
      <div className={`max-w-[88%] rounded-2xl px-4 py-2.5 ${fromCustomer ? "bg-brand-soft" : "border border-line bg-white"}`}>
        <p className="mb-1 text-xs font-semibold text-muted">{fromCustomer ? "고객" : "맘픽 자동 상담"}</p>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.content}</p>
      </div>
    </li>
  );
}
