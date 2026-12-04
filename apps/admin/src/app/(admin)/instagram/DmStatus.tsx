"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, ErrorText, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import DmSettings from "./DmSettings";

type Event = { sender_id: string; status: string; received_at: string };
const labels: Record<string, string> = {
  processing: "답장 준비 중", sending: "전송 확인 중", failed: "답장 준비 실패", unknown: "전송 결과 확인 필요",
};

export default function DmStatus() {
  const [events, setEvents] = useState<Event[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      const { data: { session } } = await supabase().auth.getSession();
      const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
      if (!session || !base || !key) throw new Error("관리자 로그인 상태를 확인해 주세요.");
      const url = new URL("/rest/v1/instagram_dm_events", base);
      url.searchParams.set("select", "sender_id,status,received_at");
      url.searchParams.set("status", "in.(processing,sending,failed,unknown)");
      url.searchParams.set("order", "received_at.desc");
      url.searchParams.set("limit", "30");
      const response = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
      if (!response.ok) throw new Error("답장 상태를 불러오지 못했어요. 연결 설정을 확인해 주세요.");
      setEvents(await response.json() as Event[]);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "답장 상태를 불러오지 못했어요.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const initial = setTimeout(() => void load(), 0);
    const timer = setInterval(() => void load(), 60_000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [load]);

  return <div className="mx-auto max-w-3xl">
    <PageTitle title="인스타그램 DM" description="자동 답장 처리 상태" />
    <DmSettings />
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">확인이 필요한 답장</h2>
        <Button type="button" onClick={() => void load()}>새로고침</Button>
      </div>
      <p className="text-sm text-muted">전송 결과를 확인할 수 없는 답장은 중복 발송을 막기 위해 다시 보내지 않습니다. 인스타그램 대화에서 직접 확인해 주세요.</p>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {loading ? <p className="text-sm text-muted">불러오는 중…</p> : null}
      {!loading && !error && !events.length ? <p className="text-sm text-muted">확인이 필요한 답장이 없어요.</p> : null}
      {events.length ? <ol className="space-y-2 text-sm">{events.map((event, index) => <li className="rounded-xl bg-background p-3" key={`${event.sender_id}-${event.received_at}-${index}`}>
        <strong>{labels[event.status] ?? "상태 확인 필요"}</strong>
        <span className="ml-2">{new Date(event.received_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</span>
        <p className="mt-1 text-muted">상대방 계정 식별번호: {event.sender_id}</p>
      </li>)}</ol> : null}
    </Card>
  </div>;
}
