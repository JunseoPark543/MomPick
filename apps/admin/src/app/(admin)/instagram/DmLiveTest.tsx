"use client";

import { useEffect, useState } from "react";

import { Button, Card, ErrorText } from "@/components/ui";

type TestRun = { id: string; username: string };
type TestReply = { received: string[]; reply: string };
type TestResult = {
  status?: "stopped" | "waiting" | "busy" | "sent" | "retrying" | "attention";
  run?: TestRun | null;
  received?: string[];
  reply?: string;
  error?: string;
};

export default function DmLiveTest() {
  const [username, setUsername] = useState("");
  const [run, setRun] = useState<TestRun | null>(null);
  const [replies, setReplies] = useState<TestReply[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [changing, setChanging] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/instagram/dm-test", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as TestResult;
        if (!response.ok) throw new Error(result.error ?? "시험 상태를 불러오지 못했어요.");
        if (result.run) {
          setRun(result.run);
          setUsername(result.run.username);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("시험 상태를 불러오지 못했어요.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!run) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function check() {
      try {
        const response = await fetch("/api/instagram/dm-test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "check", runId: run?.id }),
          signal: controller.signal,
        });
        const result = await response.json() as TestResult;
        if (!response.ok) throw new Error(result.error ?? "인스타그램 대화를 확인하지 못했어요.");
        if (controller.signal.aborted) return;
        if (result.status === "sent" && result.received && result.reply) {
          setReplies((previous) => [...previous, { received: result.received!, reply: result.reply! }]);
          setError("");
        } else if (result.status === "attention") {
          setError(result.error ?? "인스타그램에서 답장 상태를 확인해 주세요.");
          setRun(null);
          return;
        } else if (result.status === "stopped") {
          setRun(null);
          return;
        } else if (result.status === "retrying") {
          setError(result.error ?? "답장을 만들지 못했어요. 다시 확인할게요.");
        } else if (result.status === "waiting") {
          setError("");
        }
      } catch (reason) {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "인스타그램 대화를 확인하지 못했어요.");
      }
      if (!controller.signal.aborted) timer = setTimeout(check, 20_000);
    }

    void check();
    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [run]);

  async function changeTest(action: "start" | "stop") {
    setChanging(true);
    setError("");
    try {
      const response = await fetch("/api/instagram/dm-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, username, runId: run?.id }),
      });
      const result = await response.json() as TestResult;
      if (!response.ok) throw new Error(result.error ?? "시험 설정을 바꾸지 못했어요.");
      if (action === "start") {
        if (!result.run) throw new Error("시험을 시작하지 못했어요.");
        setReplies([]);
        setRun(result.run);
      } else {
        setRun(null);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "시험 설정을 바꾸지 못했어요.");
    } finally {
      setChanging(false);
    }
  }

  return (
    <Card className="mt-5 space-y-4">
      <div>
        <h2 className="text-lg font-bold">실제 인스타그램 DM 시험</h2>
        <p className="mt-1 text-sm text-muted">맘픽에서 보조 계정으로 먼저 DM을 보내고, 시험 시작 후 보조 계정에서 답장해 주세요.</p>
        <p className="mt-1 text-sm text-muted">이 화면을 열어 둔 동안 새 텍스트 DM을 약 20초마다 확인하고 Gemini로 답장합니다.</p>
        <p className="mt-1 text-sm text-muted">답장을 만들기 위해 보조 계정과의 대화 내용이 Google Gemini에 전달됩니다.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex-1 space-y-1 text-sm font-semibold">
          <span>보조 인스타그램 계정</span>
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={loading || changing || !!run}
            placeholder="예: @test_account"
            className="block w-full rounded-lg border border-line bg-white px-3 py-2 font-normal"
          />
        </label>
        {run ? (
          <Button type="button" onClick={() => void changeTest("stop")} disabled={changing}>시험 중지</Button>
        ) : (
          <Button type="button" variant="primary" onClick={() => void changeTest("start")} disabled={loading || changing || !username.trim()}>시험 시작</Button>
        )}
      </div>
      {run ? <p role="status" className="text-sm text-muted">@{run.username} 계정의 새 답장을 기다리고 있어요.</p> : null}
      {error ? <div role="alert"><ErrorText>{error}</ErrorText></div> : null}
      {replies.length ? (
        <ol className="space-y-3" aria-label="실제 DM 시험 결과">
          {replies.map((item, index) => (
            <li key={index} className="rounded-xl bg-background p-4 text-sm">
              {item.received.map((message, messageIndex) => <p key={messageIndex} className="mb-2 whitespace-pre-wrap"><strong>받은 DM</strong> {message}</p>)}
              <p className="whitespace-pre-wrap"><strong>자동으로 보낸 답장</strong> {item.reply}</p>
            </li>
          ))}
        </ol>
      ) : null}
    </Card>
  );
}
