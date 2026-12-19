"use client";

import { useEffect, useState } from "react";
import { Button, Card, ErrorText } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { DM_SETTINGS_LIMIT, DEFAULT_DM_MODEL, hasDmInstructions, validDmSettings, type DmModel, type InstagramDmSettings } from "@/lib/instagram-dm-settings";

const local = process.env.NODE_ENV === "development";
type LoadedSettings = { settings: InstagramDmSettings | null; enabled: boolean };
async function settingsRequest(method: "GET" | "PUT", settings?: InstagramDmSettings): Promise<LoadedSettings | null> {
  if (local) {
    const response = await fetch("/api/instagram/settings", {
      method, cache: "no-store", ...(settings ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) } : {}),
    });
    const result = await response.json() as { settings?: InstagramDmSettings | null; enabled?: boolean; error?: string };
    if (!response.ok) throw new Error(result.error ?? "설정을 처리하지 못했어요.");
    return method === "GET" ? { settings: result.settings ?? null, enabled: result.enabled === true } : null;
  }
  const { data: { session } } = await supabase().auth.getSession();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!session || !base || !key) throw new Error("관리자 로그인 상태를 확인해 주세요.");
  const url = new URL("/rest/v1/instagram_dm_settings", base);
  url.searchParams.set("select", "tone,guidance,model");
  if (method === "GET") url.searchParams.set("id", "eq.true");
  else url.searchParams.set("on_conflict", "id");
  const response = await fetch(url, {
    method: method === "PUT" ? "POST" : "GET", cache: "no-store",
    headers: { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json", ...(method === "PUT" ? { Prefer: "resolution=merge-duplicates,return=minimal" } : {}) },
    ...(settings ? { body: JSON.stringify({ id: true, ...settings }) } : {}),
  });
  if (!response.ok) throw new Error("설정을 처리하지 못했어요. 관리자 권한과 연결 상태를 확인해 주세요.");
  if (method === "PUT") return null;
  const rows = await response.json() as InstagramDmSettings[];
  const controlUrl = new URL("/rest/v1/instagram_dm_control", base);
  controlUrl.searchParams.set("id", "eq.true");
  controlUrl.searchParams.set("select", "enabled");
  const control = await fetch(controlUrl, { headers: { apikey: key, Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
  if (!control.ok) throw new Error("자동 답장 상태를 불러오지 못했어요.");
  const controls = await control.json() as { enabled?: unknown }[];
  if (typeof controls[0]?.enabled !== "boolean") throw new Error("자동 답장 상태를 확인하지 못했어요.");
  return { settings: rows[0] ?? null, enabled: controls[0].enabled };
}

async function changeAutoReply(enabled: boolean): Promise<void> {
  if (local) {
    const response = await fetch("/api/instagram/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) });
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error ?? "자동 답장 상태를 바꾸지 못했어요.");
    return;
  }
  const { data: { session } } = await supabase().auth.getSession();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!session || !base || !key) throw new Error("관리자 로그인 상태를 확인해 주세요.");
  const url = new URL("/rest/v1/instagram_dm_control", base);
  url.searchParams.set("id", "eq.true");
  url.searchParams.set("enabled", `eq.${!enabled}`);
  const response = await fetch(url, { method: "PATCH", headers: { apikey: key, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify({ enabled }) });
  if (!response.ok) throw new Error("자동 답장 상태를 바꾸지 못했어요. 관리자 권한과 연결 상태를 확인해 주세요.");
  const rows = await response.json() as { enabled?: unknown }[];
  if (rows.length !== 1 || rows[0].enabled !== enabled) throw new Error("자동 답장 상태를 확인하지 못했어요.");
}

export default function DmSettings({ scheduleReady = false }: { scheduleReady?: boolean }) {
  const [tone, setTone] = useState("");
  const [guidance, setGuidance] = useState("");
  const [model, setModel] = useState<DmModel>(DEFAULT_DM_MODEL);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [settingsExist, setSettingsExist] = useState(false);
  const [storedSettings, setStoredSettings] = useState<InstagramDmSettings | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [toggling, setToggling] = useState(false);
  useEffect(() => {
    let active = true;
    settingsRequest("GET").then((result) => {
      if (!active || !result) return;
      setEnabled(result.enabled); setSettingsExist(!!result.settings && hasDmInstructions(result.settings)); setStoredSettings(result.settings); setLoaded(true);
      if (result.settings) { setTone(result.settings.tone); setGuidance(result.settings.guidance); setModel(result.settings.model); }
    }).catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "설정을 불러오지 못했어요."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function save() {
    const settings = { tone: tone.trim(), guidance: guidance.trim(), model };
    if (!validDmSettings(settings)) { setError("말투 또는 안내 내용을 입력해 주세요."); return; }
    setSaving(true); setError(""); setSaved(false);
    try { await settingsRequest("PUT", settings); setTone(settings.tone); setGuidance(settings.guidance); setSettingsExist(hasDmInstructions(settings)); setStoredSettings(settings); setSaved(true); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "저장하지 못했어요."); }
    finally { setSaving(false); }
  }
  async function toggle() {
    if (!local && !enabled && !scheduleReady) return;
    if (!enabled && !settingsExist) { setError("먼저 자동 답장 설정을 저장해 주세요."); return; }
    if (!enabled && storedSettings && (tone.trim() !== storedSettings.tone || guidance.trim() !== storedSettings.guidance || model !== storedSettings.model)) {
      setError("변경한 답장 설정을 먼저 저장해 주세요."); return;
    }
    if (!local && !enabled && !window.confirm("다음 예약 시간부터 최근 24시간 안에 받은 미답변 일반 DM에 답장합니다. 공동게시물 자동화 설정은 그대로 유지됩니다. 일반 DM 자동 답장을 켤까요?")) return;
    setToggling(true); setError("");
    try { await changeAutoReply(!enabled); setEnabled(!enabled); }
    catch {
      try {
        const current = await settingsRequest("GET");
        if (!current) throw new Error("상태를 확인하지 못했어요.");
        setEnabled(current.enabled);
        setError("변경 결과를 확인하지 못해 현재 상태를 다시 불러왔어요.");
      } catch {
        setLoaded(false);
        setError("자동 답장 상태를 확인하지 못했어요. 페이지를 새로고침해 주세요.");
      }
    }
    finally { setToggling(false); }
  }
  return <Card className="mt-5 space-y-4">
    <h2 className="text-lg font-bold">일반 DM 자동 답장</h2>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-background p-4">
      <div><p className="font-semibold">예약 답장 · {!loaded ? error ? "상태 확인 필요" : "상태 확인 중" : enabled ? "켜짐" : "꺼짐"}</p>
        <p className="mt-1 text-sm text-muted">{local ? "이 스위치는 로컬 확인용이며 보조 계정 시험과 운영 설정은 별개예요." : "같은 대화의 일반 DM을 모아 한 번 답장해요. 꺼진 동안 받은 메시지도 다시 켜면 다음 예약 시간에 확인하고, 직접 답장한 대화는 건너뛰어요."}</p></div>
      <Button type="button" aria-pressed={enabled} onClick={() => void toggle()} disabled={!loaded || loading || saving || toggling || (!local && !enabled && !scheduleReady)}>{toggling ? "변경 중…" : enabled ? "일반 DM 자동 답장 끄기" : "일반 DM 자동 답장 켜기"}</Button>
    </div>
    {!local && !scheduleReady && <p role="status" className="text-sm text-muted">오늘의 예약 시간 다섯 개가 확인되면 자동 답장을 켤 수 있어요.</p>}
    {!local ? <p className="text-sm text-muted">끄기 전에 이미 전송 중인 답장은 도착할 수 있어요. 24시간이 지난 DM은 자동 답장하지 않아요.</p> : null}
    <h3 className="border-t border-line pt-4 font-semibold">공동게시물과 일반 DM의 공통 답장 설정</h3>
    <p className="text-sm text-muted">{local ? "이 컴퓨터의 Gemini 미리보기와 보조 계정 시험에만 적용돼요. 운영 설정과는 별도로 저장됩니다." : "일반 DM 자동 답장을 꺼도 공동게시물 자동화와 ‘지금 답장’에 저장한 말투를 사용해요."}</p>
    <label className="block space-y-2 text-sm font-semibold" htmlFor="dm-model">Gemini 모델
      <select id="dm-model" value={model} disabled={!loaded || loading || saving || toggling}
        onChange={(event) => { setModel(event.target.value as DmModel); setSaved(false); }} className="block w-full rounded-xl border border-line bg-white px-3 py-2 font-normal">
        <option value="gemini-3.5-flash-lite">Gemini 3.5 Flash-Lite</option>
        <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash-Lite</option>
      </select>
    </label>
    <label className="block space-y-2 text-sm font-semibold" htmlFor="dm-tone">말투·작성 방식
      <textarea id="dm-tone" rows={4} value={tone} maxLength={DM_SETTINGS_LIMIT} disabled={!loaded || loading || saving || toggling}
        onChange={(event) => { setTone(event.target.value); setSaved(false); }} className="block w-full rounded-xl border border-line bg-white px-3 py-2 font-normal" />
    </label>
    <label className="block space-y-2 text-sm font-semibold" htmlFor="dm-guidance">답장 조건·안내 내용
      <textarea id="dm-guidance" rows={6} value={guidance} maxLength={DM_SETTINGS_LIMIT} disabled={!loaded || loading || saving || toggling}
        onChange={(event) => { setGuidance(event.target.value); setSaved(false); }} className="block w-full rounded-xl border border-line bg-white px-3 py-2 font-normal" />
    </label>
    {error ? <ErrorText>{error}</ErrorText> : null}
    {saved ? <p role="status" className="text-sm text-muted">저장했어요.</p> : null}
    <div className="flex justify-end"><Button type="button" variant="primary" disabled={!loaded || loading || saving || toggling || !validDmSettings({ tone, guidance, model })} onClick={() => void save()}>{saving ? "저장 중…" : "설정 저장"}</Button></div>
  </Card>;
}
