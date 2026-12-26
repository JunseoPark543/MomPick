"use client";

import { useState } from "react";
import { Button } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { formatDateTime } from "@/lib/format";

type Context = { nickname: string | null; reporter_count: number; held_until: string | null;
  excerpts: {other: boolean; text: string}[] };

export default function TradeReview({id, dismissed, reload}: {id: string; dismissed: boolean; reload: () => void}) {
  const [data, setData] = useState<Context | null>(null);
  const [note, setNote] = useState("");
  const [days, setDays] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function review() {
    setBusy(true);
    setError("");
    const result = await supabase().rpc("trade_report_context", { p_report_id: id }).single();
    setBusy(false);
    if (result.error) return setError("신고 내용을 불러오지 못했어요.");
    setData(result.data as Context);
  }

  async function change(duration: number) {
    if (!data || note.trim().length < 2 || busy) return;
    const action = duration ? duration + "일간 매물 등록과 채팅, 거래를 제한" : "거래 제한을 해제";
    if (!window.confirm((data.nickname || "해당 회원") + "님의 " + action + "할까요?")) return;
    setBusy(true);
    const result = await supabase().rpc("manage_trade_hold", {p_report_id:id, p_days:duration, p_note:note.trim()});
    setBusy(false);
    if (result.error) return setError(result.error.message);
    setData(null);
    setNote("");
    reload();
  }

  return <div className="mt-2 max-w-sm whitespace-normal">
    <Button disabled={busy} onClick={() => data ? setData(null) : void review()}>{data ? "검토 닫기" : "거래 신고 검토"}</Button>
    {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
    {data && <div className="mt-2 grid min-w-60 gap-3 rounded-xl bg-black/5 p-3">
      <b>{data.nickname ?? "상대방"} · 최근 30일 신고자 {data.reporter_count}명</b>
      {data.held_until && <p>제한 종료 {formatDateTime(data.held_until)}</p>}
      {data.excerpts.length > 0 && <div className="max-h-52 space-y-2 overflow-y-auto break-words">
        <p>신고 직전 대화 최대 20개</p>
        {data.excerpts.map((m,i) => <p key={i}><b>{m.other ? "상대방" : "신고자"}</b>　{m.text}</p>)}
      </div>}
      {(!dismissed || data.held_until) && <>
        <input aria-label="조치 사유" className="rounded border bg-white p-2" value={note} maxLength={200}
          placeholder="처리 사유 (개인정보 제외)" onChange={e=>setNote(e.target.value)} />
        {!data.held_until && <select aria-label="거래 제한 기간" onChange={e=>setDays(Number(e.target.value))} value={days}>
          {[1,3,7].map(n=><option value={n} key={n}>{n}일</option>)}
        </select>}
        <Button variant="danger" disabled={busy || note.trim().length<2}
          onClick={()=>void change(data.held_until ? 0 : days)}>{data.held_until ? "제한 해제" : "거래 일시 제한"}</Button>
      </>}
    </div>}
  </div>;
}
