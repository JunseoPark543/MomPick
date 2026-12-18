"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card, ErrorText } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { unwrap, useLoad } from "@/lib/useLoad";

const local = process.env.NODE_ENV === "development";
const deliveries: Record<string, string> = {
  sent: "첫 DM 발송 완료",
  skipped: "첫 DM 건너뜀",
  failed: "첫 DM 실패",
  unknown: "발송 결과 확인 필요",
};
const outcomes: Record<string, string> = {
  ok: "확인 완료",
  more: "남은 초대는 다음에 확인해요.",
  limited: "사용량 제한으로 잠시 쉬고 있어요.",
  permission: "Meta 계정 연결과 권한을 확인해 주세요.",
  failed: "초대를 처리하지 못했어요. 인스타그램에서 확인해 주세요.",
  unknown: "수락 결과를 알 수 없어요. 인스타그램에서 직접 확인해 주세요.",
};

function koreaTime(value: string) {
  return new Date(value).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

export default function CollaborationSettings() {
  const [preview, setPreview] = useState(false);
  const [previewFollowup, setPreviewFollowup] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const { data, loading, error, reload } = useLoad(async () => {
    if (local) return null;
    const sb = supabase();
    const [control, attempts, openings, reactions] = await Promise.all([
      sb.from("instagram_collab_control").select("*").eq("id", true).single(),
      sb.from("instagram_collab_attempts").select("attempted_at,media_id,status")
        .in("status", ["failed", "unknown", "sending"]).order("attempted_at", { ascending: false }).limit(10),
      sb.from("instagram_collab_attempts").select("attempted_at,media_id,dm_status")
        .not("dm_status", "is", null).order("attempted_at", { ascending: false }).limit(3),
      sb.from("instagram_dm_events").select("updated_at").eq("status", "reacted")
        .order("updated_at", { ascending: false }).limit(1),
    ]);
    if (control.error || !control.data) throw new Error("공동게시물 설정을 불러올 수 없어요. 서버 설치와 관리자 권한을 확인해 주세요.");
    const tick = Date.parse(control.data.last_tick_at ?? "");
    return {
      control: control.data, attempts: attempts.data, openings: openings.data, lastHeart: reactions.data?.[0]?.updated_at,
      ready: Math.abs(Date.now() - tick) < 35 * 60_000,
    };
  });

  useEffect(() => {
    if (local) return;
    const timer = setInterval(reload, 60_000);
    return () => clearInterval(timer);
  }, [reload]);

  const enabled = local ? preview : data?.control.enabled;
  const followup = local ? previewFollowup : data?.control.followup_enabled;
  const canToggle = local || (!loading && enabled !== undefined && (enabled || (data?.ready && !error)));
  const canChangeFollowup = local || (!loading && followup !== undefined && (followup || (data?.ready && !error)));

  async function toggle(field: "enabled" | "followup_enabled") {
    const accepting = field === "enabled";
    const current = accepting ? enabled : followup;
    if (current === undefined || saving || !(accepting ? canToggle : canChangeFollowup)) return;
    if (local) { (accepting ? setPreview : setPreviewFollowup)(!current); return; }
    const prompt = accepting
      ? "현재 대기 중인 초대와 앞으로 들어오는 모든 계정의 초대를 수락합니다. 게시물이 @mompik_2026 프로필에도 공개됩니다." +
        (followup ? " DM 자동 답장도 켜져 있으면 게시물에 대한 첫 DM을 보냅니다." : "") + " 자동 수락을 켤까요?"
      : "DM 자동 답장이 켜져 있으면 자동 수락한 게시물 본문을 Gemini에 보내 짧은 첫 DM을 작성하고 발송합니다. 이후 질문에는 글로 답하고, 질문이 없으면 하트를 남깁니다. 켤까요?";
    if (!current && !window.confirm(prompt)) return;
    setSaving(true);
    setActionError("");
    try {
      const patch = accepting ? { enabled: !current } : { followup_enabled: !current };
      const row = unwrap(await supabase().from("instagram_collab_control")
        .update(patch).eq("id", true).eq(field, current).select("*").single());
      if (row[field] !== !current) throw new Error();
    } catch {
      setActionError("변경 결과를 확인하지 못했어요. 다시 불러온 상태를 확인해 주세요.");
    } finally {
      setSaving(false);
      reload();
    }
  }

  const control = data?.control;
  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">공동게시물 자동 수락</h2>
        <Badge tone={enabled ? "green" : "gray"}>{enabled === undefined ? "상태 확인 필요" : enabled ? "켜짐" : "꺼짐"}</Badge>
      </div>
      <p className="text-sm leading-relaxed">
        15분마다 모든 계정의 공동 작업자 초대를 확인해요. 켜면 기존 초대까지 수락해 피드·릴스가 맘픽 프로필에도 공개돼요.
        끄더라도 수락한 게시물은 그대로 남아요.
      </p>
      {local ? <p className="text-sm text-muted">미리보기용 스위치예요. 실제 초대는 수락하지 않아요.</p> : (
        <div className="space-y-2 text-sm text-muted">
          {control && !data?.ready ? <p role="status">최근 35분 안에 예약 서버가 연결되지 않았어요. 연결 후 켤 수 있어요.</p> : null}
          {control?.last_tick_at ? <p>예약 서버 확인 · {koreaTime(control.last_tick_at)} (한국 시간)</p> : null}
          {control?.last_checked_at ? (
            <p>최근 초대 확인 · {koreaTime(control.last_checked_at)} · {control.last_accepted}건 수락 · {outcomes[control.last_result ?? ""]}</p>
          ) : null}
          {data && !data.attempts ? <p>수락 기록을 불러올 수 없어요.</p> : null}
          {data?.attempts?.length ? (
            <div className="rounded-xl bg-background p-3">
              <p className="font-semibold">처리 중이거나 직접 확인할 게시물</p>
              {data.attempts.map((a) => <p className="mt-1 break-all" key={a.media_id}>
                {koreaTime(a.attempted_at)} · {a.status === "sending" ? "수락 확인 중" : a.status === "failed" ? "수락 실패" : "결과 확인 필요"} · {a.media_id}
              </p>)}
            </div>
          ) : null}
        </div>
      )}
      <ErrorText>{actionError || error}</ErrorText>
      <div className="flex flex-wrap justify-end gap-2">
        {!local && <Button type="button" onClick={reload} disabled={loading || saving}>상태 새로고침</Button>}
        <Button type="button" aria-pressed={enabled} onClick={() => void toggle("enabled")} disabled={!canToggle || saving}>
          {saving ? "변경 중…" : enabled ? "자동 수락 끄기" : "자동 수락 켜기"}
        </Button>
      </div>
      <section className="space-y-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold">수락 후 첫 DM과 하트</h3>
          <Badge tone={followup ? "green" : "gray"}>{followup === undefined ? "설치 확인 필요" : followup ? "켜짐" : "꺼짐"}</Badge>
        </div>
        <p className="text-sm leading-relaxed">
          자동 수락과 DM 자동 답장이 모두 켜져 있으면 게시물 본문에 담긴 이야기에 짧은 한 문장으로 답해요.
          같은 계정에서 한 번에 여러 건을 보내면 가장 최근에 올린 글에만 답해요.
          최신 글이나 본문, 최근 24시간 안에 상대가 보낸 대화를 확인할 수 없으면 건너뛰어요.
        </p>
        <div className="space-y-2 rounded-xl bg-background p-3 text-sm">
          <p className="font-semibold">이후 예약 시간에 상대의 답장을 모아서 확인해요.</p>
          <p>“네, 감사합니다!” → 마지막 메시지에 ❤️만 표시</p>
          <p>“다음에도 초대해도 되나요?” → 하트 없이 글로 답장</p>
        </div>
        {local ? <p className="text-sm text-muted">미리보기에서는 DM과 하트를 보내지 않아요.</p> : (
          <div className="space-y-1 text-sm text-muted">
            {data && !data.openings ? <p>첫 DM 처리 기록을 확인할 수 없어요.</p> : null}
            {data?.openings?.map((a) => <p key={a.media_id} className="break-all">{koreaTime(a.attempted_at)} · {deliveries[a.dm_status ?? ""]} · {a.media_id}</p>)}
            {data?.lastHeart ? <p>최근 하트 · {koreaTime(data.lastHeart)}</p> : null}
          </div>
        )}
        <div className="flex justify-end">
          <Button type="button" aria-pressed={followup} onClick={() => void toggle("followup_enabled")} disabled={!canChangeFollowup || saving}>
            {followup ? "첫 DM과 하트 끄기" : "첫 DM과 하트 켜기"}
          </Button>
        </div>
      </section>
    </Card>
  );
}
