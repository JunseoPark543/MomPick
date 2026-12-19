"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, ErrorText, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import DmSettings from "./DmSettings";
import CollaborationSettings from "./CollaborationSettings";
import InstagramAlerts from "./InstagramAlerts";
import ReplyNow from "./ReplyNow";

type Event = { sender_id: string; status: string; received_at: string };
type Slot = { scheduled_at: string };
const labels: Record<string, string> = {
  queued: "예약 답장 대기 중", processing: "답장 준비 중", sending: "전송 확인 중", failed: "답장 또는 하트 처리 실패", unknown: "전송 결과 확인 필요", expired: "24시간 경과 · 직접 확인 필요",
};

export default function DmStatus() {
  const [events, setEvents] = useState<Event[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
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
      url.searchParams.set("status", "in.(queued,processing,sending,failed,unknown,expired)");
      url.searchParams.set("order", "received_at.desc");
      url.searchParams.set("limit", "30");
      const response = await fetch(url, { headers: { apikey: key, Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
      if (!response.ok) throw new Error("답장 상태를 불러오지 못했어요. 연결 설정을 확인해 주세요.");
      setEvents(await response.json() as Event[]);
      const day = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const scheduleUrl = new URL("/rest/v1/instagram_dm_schedule_slots", base);
      scheduleUrl.searchParams.set("select", "scheduled_at");
      scheduleUrl.searchParams.set("day", `eq.${day}`);
      scheduleUrl.searchParams.set("order", "scheduled_at.asc");
      const schedule = await fetch(scheduleUrl, { headers: { apikey: key, Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
      if (!schedule.ok) throw new Error("예약 서버 설치와 연결 상태를 확인해 주세요. 오늘의 답장 시간을 불러오지 못했어요.");
      setSlots(await schedule.json() as Slot[]);
      setError("");
    } catch (reason) {
      setSlots([]);
      setError(reason instanceof Error ? reason.message : "답장 상태를 불러오지 못했어요.");
    } finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const initial = setTimeout(() => void load(), 0);
    const timer = setInterval(() => void load(), 60_000);
    return () => { clearTimeout(initial); clearInterval(timer); };
  }, [load]);

  return <div className="mx-auto max-w-3xl space-y-5">
    <PageTitle title="인스타그램" description="@mompik_2026 · 공동게시물과 DM을 각각 관리해요." />
    <ReplyNow onComplete={load} />
    <InstagramAlerts />
    <Card className="space-y-2">
      <h2 className="text-lg font-bold">오늘의 예약 시간</h2>
      <p className="text-sm text-muted">공동게시물과 일반 DM은 같은 시간표를 써요. 한국 시간 오전 8시부터 밤 11시 59분 사이에 다섯 번, 켜 둔 기능만 실행해요.</p>
      <p className="text-sm">{slots.length ? slots.map((slot) => new Date(slot.scheduled_at).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" })).join(" · ") : error ? "예약 시간 확인 필요" : "오늘의 답장 시간을 준비하고 있어요."}</p>
    </Card>
    <CollaborationSettings scheduleReady={slots.length === 5 && !error} />
    <DmSettings scheduleReady={slots.length === 5 && !error} />
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">답장 처리 상태</h2>
        <Button type="button" onClick={() => void load()}>새로고침</Button>
      </div>
      <p className="text-sm text-muted">전송 결과를 확인할 수 없는 답장은 중복 발송을 막기 위해 다시 보내지 않습니다. 인스타그램 대화에서 직접 확인해 주세요.</p>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {loading ? <p className="text-sm text-muted">불러오는 중…</p> : null}
      {!loading && !error && !events.length ? <p className="text-sm text-muted">대기 중이거나 확인할 답장이 없어요.</p> : null}
      {events.length ? <ol className="space-y-2 text-sm">{events.map((event, index) => <li className="rounded-xl bg-background p-3" key={`${event.sender_id}-${event.received_at}-${index}`}>
        <strong>{labels[event.status] ?? "상태 확인 필요"}</strong>
        <span className="ml-2">{new Date(event.received_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</span>
        <p className="mt-1 text-muted">상대방 계정 식별번호: {event.sender_id}</p>
      </li>)}</ol> : null}
    </Card>
  </div>;
}
