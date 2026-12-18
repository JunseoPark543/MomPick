"use client";

import { useEffect, useState } from "react";
import type { Database } from "@mompick/shared";
import { Badge, Button, Card, ErrorText } from "@/components/ui";
import { deviceStatus, registerPush, unregisterPush } from "@/lib/instagram-push";
import { supabase } from "@/lib/supabase";
import { unwrap, useLoad } from "@/lib/useLoad";

const local = process.env.NODE_ENV === "development";
const titles: Record<string, string> = {
  invite: "공동게시물 초대 도착", accepted: "공동게시물 수락 완료", sent: "DM 발송 완료",
  received: "새 텍스트 DM 도착", heart: "하트 반응 완료", error: "오류 · 확인 필요",
};
const status: Record<string, string> = { sent: "전송", failed: "실패", partial: "일부 실패", pending: "결과 확인 중", inbox: "웹 기록" };
type Settings = Database["public"]["Tables"]["instagram_alert_settings"]["Row"];
type Change = Partial<Pick<Settings, "web_enabled" | "telegram_enabled" | "telegram_preview" | "kinds">>;
type Entry = Database["public"]["Tables"]["instagram_alerts"]["Row"];
const demo: Settings = {
  id: true, web_enabled: false, telegram_enabled: false, telegram_preview: false, kinds: Object.keys(titles),
  checked_at: null, telegram_ready: true, vapid_public_key: null,
};

function Toggle({ label, on, disabled, toggle }: { label: string; on: boolean; disabled: boolean; toggle: () => void }) {
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={on} disabled={disabled} onClick={toggle}
      className="inline-flex min-h-11 shrink-0 items-center gap-2 text-xs font-semibold disabled:opacity-50">
      {on ? "켜짐" : "꺼짐"}
      <span aria-hidden className={"flex h-6 w-11 rounded-full p-1 transition-colors " + (on ? "bg-brand" : "bg-gray-300")}>
        <span className={"h-4 w-4 rounded-full bg-white shadow-sm transition-transform " + (on ? "translate-x-5" : "")} />
      </span>
    </button>
  );
}

export default function InstagramAlerts() {
  const [preview, setPreview] = useState(demo);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { data, reload, loading, error } = useLoad(async () => {
    if (local) return { settings: demo, entries: [] as Entry[], device: "off" };
    const db = supabase();
    const [prefs, recent] = await Promise.all([
      db.from("instagram_alert_settings").select("*").eq("id", true).single(),
      db.from("instagram_alerts").select("*").order("created_at", { ascending: false }).limit(12),
    ]);
    const settings = unwrap(prefs);
    const device = await deviceStatus(settings.vapid_public_key).catch(() => "unknown");
    return { settings, entries: unwrap(recent), device };
  });
  useEffect(() => {
    if (local || busy) return;
    const refresh = () => { if (!document.hidden) reload(); };
    const timer = setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, [busy, reload]);

  const s = local ? preview : data?.settings;
  const device = data?.device;
  const registered = device === "registered" || device === "outdated";
  const disabled = busy || loading || !!error;
  async function act(fn: () => Promise<void>) {
    if (disabled) return;
    setBusy(true);
    setProblem("");
    try { await fn(); }
    catch { setProblem("변경을 확인하지 못했어요. 브라우저 알림 권한과 연결 상태를 확인해 주세요."); }
    finally { setBusy(false); reload(); }
  }
  function update(patch: Change) {
    if (!s || disabled) return;
    if (local) { setPreview({ ...s, ...patch }); return; }
    if (patch.telegram_enabled && !window.confirm("맘픽 운영용 텔레그램 개인 대화로 선택한 항목을 알릴까요?")) return;
    if (patch.telegram_preview && !window.confirm("상대 계정명과 맘픽이 보낸 답장 일부가 텔레그램으로 전달돼요. 개인 대화인지 확인하셨나요?")) return;
    void act(async () => {
      unwrap(await supabase().from("instagram_alert_settings").update(patch).eq("id", true)
        .eq("web_enabled", s.web_enabled).eq("telegram_enabled", s.telegram_enabled)
        .eq("telegram_preview", s.telegram_preview).filter("kinds", "eq", "{" + s.kinds.join(",") + "}").select("id").single());
    });
  }
  const latest = data?.entries[0];
  return (
    <section id="alerts" className="scroll-mt-4">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">운영 알림</h2>
          {local ? <Badge tone="brand">미리보기</Badge> : <Button disabled={busy || loading} onClick={reload}>알림 새로고침</Button>}
        </div>
        <p className="text-sm text-muted">{local ? "화면에서만 바뀌며 실제 알림은 보내지 않아요." :
          "알림만 켜도 돼요. 초대 수락과 답장 설정은 바뀌지 않아요."}</p>
        {error ? <ErrorText>알림 설정을 불러오지 못했어요. 서버 적용 상태와 관리자 권한을 확인해 주세요.</ErrorText> : null}
        {!s && loading ? <p role="status" className="text-sm">알림 상태 확인 중…</p> : null}
        {s ? <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line px-4 pb-4 pt-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">관리자 웹</h3>
                <Toggle label="관리자 웹 알림" on={s.web_enabled} disabled={disabled} toggle={() => update({ web_enabled: !s.web_enabled })} />
              </div>
              <p className="text-sm text-muted">웹에서 기록을 보고 등록된 기기로 푸시를 받아요.</p>
              {!local && (s.web_enabled || registered) ? <div className="mt-3 space-y-2 text-sm">
                {device === "unsupported" ? <p>iPhone은 홈 화면에 추가한 뒤 열어 주세요. 지원 브라우저에서 등록할 수 있어요.</p>
                  : device === "denied" ? <p>기기 설정에서 이 사이트 알림을 허용해 주세요.</p>
                  : !s.vapid_public_key && !registered ? <p>웹 기록만 사용 중이에요. 푸시 키 연결을 기다리고 있어요.</p>
                  : <>
                    {device === "outdated" ? <p>푸시 키가 바뀌었어요. 해제 후 다시 등록해 주세요.</p> : null}
                    <Button disabled={disabled} onClick={() => act(() => registered ? unregisterPush() : registerPush(s.vapid_public_key!))}>
                      {registered ? "이 기기 푸시 해제" : "이 기기 푸시 받기"}
                    </Button>
                  </>}
              </div> : null}
            </div>
            <div className="rounded-xl border border-line px-4 pb-4 pt-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">텔레그램</h3>
                <Toggle label="텔레그램 알림" on={s.telegram_enabled} disabled={disabled || (!s.telegram_enabled && !s.telegram_ready)}
                  toggle={() => update({ telegram_enabled: !s.telegram_enabled, telegram_preview: false })} />
              </div>
              <p className="text-sm text-muted">{s.telegram_ready ? "연결한 개인 대화로 알림을 받아요." : "봇과 개인 대화를 서버에 연결하면 켤 수 있어요."}</p>
              {s.telegram_enabled ? <label className="mt-3 flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1 accent-brand" checked={s.telegram_preview} disabled={disabled}
                  onChange={(e) => update({ telegram_preview: e.target.checked })} />
                보낸 답장 미리보기 포함
              </label> : null}
            </div>
          </div>
          <details className="rounded-xl bg-background px-4 py-3 text-sm">
            <summary className="cursor-pointer font-semibold">받을 알림 선택 · {s.kinds.length}개</summary>
            <div className="mt-3 grid gap-x-3 sm:grid-cols-2">
              {Object.entries(titles).map(([kind, title]) => {
                const on = s.kinds.includes(kind);
                return <label key={kind} className="flex min-h-10 items-center gap-2">
                  <input type="checkbox" className="h-4 w-4 accent-brand" checked={on} disabled={disabled || (on && s.kinds.length === 1)}
                    onChange={() => update({ kinds: on ? s.kinds.filter((k) => k !== kind) : [...s.kinds, kind] })} />
                  {title}
                </label>;
              })}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">모든 관리자와 두 채널에 공통으로 적용돼요. 초대는 15분마다 확인하며, 첫 확인 때 기존 대기 건도 포함해요. 모두 중단할 때는 두 채널을 꺼 주세요.</p>
          </details>
          <ErrorText>{problem}</ErrorText>
          {latest ? <details>
            <summary className="cursor-pointer text-sm font-semibold">최근 알림 · {titles[latest.kind]}</summary>
            <ol className="mt-2 divide-y divide-line">
              {data?.entries.map((e) => <li key={e.id} className="py-2 text-sm">
                <div className="flex flex-wrap justify-between gap-1">
                  <span>{titles[e.kind]}</span>
                  <time className="text-xs text-muted">{new Date(e.created_at).toLocaleString("ko-KR", {
                    timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
                  })}</time>
                </div>
                <p className="mt-1 text-xs text-muted">
                  {[e.web_status !== "off" && (e.web_status === "inbox" ? "웹 기록" : "푸시 " + status[e.web_status]),
                    e.telegram_status !== "off" && "텔레그램 " + status[e.telegram_status]].filter(Boolean).join(" · ")}
                </p>
              </li>)}
            </ol>
          </details> : <p className="text-xs text-muted">아직 받은 알림이 없어요. 기록은 14일 동안 보관해요.</p>}
        </> : null}
      </Card>
    </section>
  );
}
