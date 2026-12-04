"use client";

import { useState } from "react";
import { Button, Card, ErrorText } from "@/components/ui";
import { DM_PREVIEW_MESSAGE_LIMIT, DM_PREVIEW_TEXT_LIMIT, type DmPreviewMessage } from "@/lib/instagram-dm-preview";

export default function GeminiPreview() {
  const [messages, setMessages] = useState<DmPreviewMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function send() {
    const content = draft.trim();
    if (!content || pending) return;
    const next: DmPreviewMessage[] = [...messages, { role: "user", content }];
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/instagram/dm-preview", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-DM_PREVIEW_MESSAGE_LIMIT) }),
      });
      const result = await response.json() as { reply?: string; error?: string };
      if (!response.ok || !result.reply) throw new Error(result.error ?? "답장을 만들지 못했어요.");
      setMessages([...next, { role: "assistant", content: result.reply }]);
      setDraft("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "답장을 만들지 못했어요.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="mt-5 space-y-4">
      <h2 className="text-lg font-bold">Gemini 답장 미리보기</h2>
      <p className="text-sm text-muted">예시 대화를 Gemini에 보내 답장을 확인합니다. 인스타그램으로는 전송되지 않아요.</p>
      {messages.length ? <ol className="space-y-2 text-sm">{messages.map((message, index) => (
        <li className="whitespace-pre-wrap rounded-xl bg-background p-3" key={index}>
          <strong>{message.role === "user" ? "보호자" : "맘픽"}</strong> {message.content}
        </li>
      ))}</ol> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <label htmlFor="gemini-preview-message" className="text-sm font-semibold">시험 메시지</label>
        <textarea id="gemini-preview-message" rows={2} value={draft} disabled={pending} onChange={(event) => setDraft(event.target.value)}
          maxLength={DM_PREVIEW_TEXT_LIMIT} className="block w-full rounded-xl border border-line bg-white px-3 py-2 text-sm"
          placeholder="공동게시물 초대는 어떻게 하나요?" />
        <div className="flex justify-end gap-2">
          <Button type="button" disabled={pending || !messages.length} onClick={() => setMessages([])}>대화 초기화</Button>
          <Button type="submit" variant="primary" disabled={pending || !draft.trim()}>{pending ? "답장 작성 중…" : "답장 확인"}</Button>
        </div>
      </form>
    </Card>
  );
}
