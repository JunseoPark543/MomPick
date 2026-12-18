"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card, ErrorText } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { unwrap, useLoad } from "@/lib/useLoad";

const local = process.env.NODE_ENV === "development";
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
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const { data, loading, error, reload } = useLoad(async () => {
    if (local) return null;
    const sb = supabase();
    const [control, attempts] = await Promise.all([
      sb.from("instagram_collab_control").select("*").eq("id", true).single(),
      sb.from("instagram_collab_attempts").select("attempted_at,media_id,status")
        .in("status", ["failed", "unknown", "sending"]).order("attempted_at", { ascending: false }).limit(10),
    ]);
    if (control.error || !control.data) throw new Error("공동게시물 설정을 불러올 수 없어요. 서버 설치와 관리자 권한을 확인해 주세요.");
    const tick = Date.parse(control.data.last_tick_at ?? "");
    return { control: control.data, attempts: attempts.data, ready: Math.abs(Date.now() - tick) < 35 * 60_000 };
  });

  useEffect(() => {
    if (local) return;
    const timer = setInterval(reload, 60_000);
    return () => clearInterval(timer);
  }, [reload]);

  const enabled = local ? preview : data?.control.enabled;
  const canToggle = local || (!loading && enabled !== undefined && (enabled || (data?.ready && !error)));

  async function toggle() {
    if (!canToggle || saving) return;
    if (local) { setPreview(!preview); return; }
    if (enabled === undefined) return;
    if (!enabled && !window.confirm("현재 대기 중인 초대와 앞으로 들어오는 모든 계정의 초대를 수락합니다. 게시물이 @mompik_2026 프로필에도 공개됩니다. 자동 수락을 켤까요?")) return;
    setSaving(true);
    setActionError("");
    try {
      const row = unwrap(await supabase().from("instagram_collab_control")
        .update({ enabled: !enabled }).eq("id", true).eq("enabled", enabled).select("enabled").single());
      if (row.enabled === enabled) throw new Error();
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
        <Button type="button" aria-pressed={enabled} onClick={() => void toggle()} disabled={!canToggle || saving}>
          {saving ? "변경 중…" : enabled ? "자동 수락 끄기" : "자동 수락 켜기"}
        </Button>
      </div>
    </Card>
  );
}
