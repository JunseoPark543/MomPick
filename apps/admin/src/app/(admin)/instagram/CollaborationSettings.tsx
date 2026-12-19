"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card, ErrorText } from "@/components/ui";
import { hasDmInstructions, validDmSettings } from "@/lib/instagram-dm-settings";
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

export default function CollaborationSettings({ scheduleReady = false }: { scheduleReady?: boolean }) {
  const [preview, setPreview] = useState(false);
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
    if (!("last_slot_at" in control.data) || control.data.enabled !== control.data.followup_enabled) {
      throw new Error("공동게시물 예약 설정을 확인해 주세요. 서버 업데이트가 필요해요.");
    }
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
  const canToggle = local || (!loading && enabled !== undefined && (enabled || (data?.ready && scheduleReady && !error)));

  async function toggle() {
    if (enabled === undefined || saving || !canToggle) return;
    if (local) { setPreview(!enabled); return; }
    if (!enabled && !window.confirm(
      "다음 예약 시간부터 기존 대기 건을 포함해 모든 계정의 초대를 수락합니다. 게시물이 @mompik_2026 프로필에 공개됩니다.\n\n" +
      "수락 직후 게시물 본문을 Gemini에 보내 첫 DM을 작성하고 발송합니다. 이후 예약 시간에 질문에는 글로 답하고, 그 외에는 하트를 남깁니다.\n\n" +
      "일반 DM 설정은 그대로 유지됩니다. 공동게시물 자동화를 켤까요?"
    )) return;
    setSaving(true);
    setActionError("");
    try {
      const sb = supabase();
      if (!enabled) {
        const { data: settings, error } = await sb.from("instagram_dm_settings").select("tone,guidance,model").eq("id", true).maybeSingle();
        if (error || !validDmSettings(settings) || !hasDmInstructions(settings)) {
          setActionError("먼저 아래에서 말투나 안내 내용을 저장해 주세요. 일반 DM 자동 답장은 꺼 두셔도 돼요.");
          return;
        }
      }
      const row = unwrap(await sb.from("instagram_collab_control")
        .update({ enabled: !enabled, followup_enabled: !enabled })
        .eq("id", true).eq("enabled", enabled).select("*").single());
      if (row.enabled !== !enabled || row.followup_enabled !== !enabled) throw new Error();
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
        <h2 className="text-lg font-bold">공동게시물 자동 수락과 답장</h2>
        <Badge tone={enabled ? "green" : "gray"}>{enabled === undefined ? "상태 확인 필요" : enabled ? "켜짐" : "꺼짐"}</Badge>
      </div>
      <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed">
        <li><strong>예약 시간에 수락</strong> · 대기 중인 초대를 수락하면 맘픽 프로필에도 게시물이 공개돼요.</li>
        <li><strong>수락 직후 첫 DM</strong> · 같은 계정의 초대가 여러 건이면 가장 최근 게시물에 한 번만 보내요.</li>
        <li><strong>다음 예약 시간에 응답</strong> · 상대가 질문하면 글로 답하고, 인사나 감사에는 마지막 메시지에 하트만 남겨요.</li>
      </ol>
      <p className="text-sm leading-relaxed text-muted">
        게시물 본문이나 최근 24시간 내 상대의 메시지가 확인되지 않으면 첫 DM을 건너뛰어요. 일반 DM 자동 답장과 따로 작동해요.
      </p>
      {local ? <p className="text-sm text-muted">미리보기용 스위치예요. 실제 초대는 수락하지 않아요.</p> : (
        <div className="space-y-2 text-sm text-muted">
          {control && !data?.ready ? <p role="status">최근 35분 안에 예약 서버가 연결되지 않았어요. 연결 후 켤 수 있어요.</p> : null}
          {!scheduleReady && !enabled ? <p role="status">오늘의 예약 시간 다섯 개가 확인되면 켤 수 있어요.</p> : null}
          {control?.last_tick_at ? <p>예약 서버 확인 · {koreaTime(control.last_tick_at)} (한국 시간)</p> : null}
          {control?.last_checked_at ? (
            <p>최근 예약 처리 · {koreaTime(control.last_checked_at)} · {control.last_accepted}건 수락 · {outcomes[control.last_result ?? ""]}</p>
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
          {saving ? "변경 중…" : enabled ? "공동게시물 자동화 끄기" : "공동게시물 자동화 켜기"}
        </Button>
      </div>
      {!local && (
        <div className="space-y-1 text-sm text-muted">
          {data && !data.openings ? <p>첫 DM 처리 기록을 확인하지 못했어요.</p> : null}
          {data?.openings?.map((a) => <p key={a.media_id}>{koreaTime(a.attempted_at)} · {deliveries[a.dm_status ?? ""]}</p>)}
          {data?.lastHeart ? <p>최근 하트 · {koreaTime(data.lastHeart)}</p> : null}
        </div>
      )}
    </Card>
  );
}
