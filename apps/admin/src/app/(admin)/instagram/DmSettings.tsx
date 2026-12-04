"use client";

import { useEffect, useState } from "react";
import { Button, Card, ErrorText } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { DM_SETTINGS_LIMIT, validDmSettings, type InstagramDmSettings } from "@/lib/instagram-dm-settings";

const local = process.env.NODE_ENV === "development";
async function settingsRequest(method: "GET" | "PUT", settings?: InstagramDmSettings): Promise<InstagramDmSettings | null> {
  if (local) {
    const response = await fetch("/api/instagram/settings", {
      method, cache: "no-store", ...(settings ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(settings) } : {}),
    });
    const result = await response.json() as { settings?: InstagramDmSettings | null; error?: string };
    if (!response.ok) throw new Error(result.error ?? "설정을 처리하지 못했어요.");
    return result.settings ?? null;
  }
  const { data: { session } } = await supabase().auth.getSession();
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!session || !base || !key) throw new Error("관리자 로그인 상태를 확인해 주세요.");
  const url = new URL("/rest/v1/instagram_dm_settings", base);
  url.searchParams.set("select", "tone,guidance");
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
  return rows[0] ?? null;
}

export default function DmSettings() {
  const [tone, setTone] = useState("");
  const [guidance, setGuidance] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    settingsRequest("GET").then((settings) => {
      if (!active || !settings) return;
      setTone(settings.tone); setGuidance(settings.guidance);
    }).catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : "설정을 불러오지 못했어요."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  async function save() {
    const settings = { tone: tone.trim(), guidance: guidance.trim() };
    if (!validDmSettings(settings)) { setError("말투 또는 안내 내용을 입력해 주세요."); return; }
    setSaving(true); setError(""); setSaved(false);
    try { await settingsRequest("PUT", settings); setTone(settings.tone); setGuidance(settings.guidance); setSaved(true); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "저장하지 못했어요."); }
    finally { setSaving(false); }
  }
  return <Card className="mt-5 space-y-4">
    <h2 className="text-lg font-bold">자동 답장 설정</h2>
    <p className="text-sm text-muted">{local ? "이 컴퓨터의 Gemini 미리보기에만 적용돼요. 운영 설정과는 별도로 저장됩니다." : "저장한 설정은 이후 새 DM의 자동 답장에 바로 적용돼요."}</p>
    <label className="block space-y-2 text-sm font-semibold" htmlFor="dm-tone">말투·작성 방식
      <textarea id="dm-tone" rows={4} value={tone} maxLength={DM_SETTINGS_LIMIT} disabled={loading || saving}
        onChange={(event) => { setTone(event.target.value); setSaved(false); }} className="block w-full rounded-xl border border-line bg-white px-3 py-2 font-normal" />
    </label>
    <label className="block space-y-2 text-sm font-semibold" htmlFor="dm-guidance">답장 조건·안내 내용
      <textarea id="dm-guidance" rows={6} value={guidance} maxLength={DM_SETTINGS_LIMIT} disabled={loading || saving}
        onChange={(event) => { setGuidance(event.target.value); setSaved(false); }} className="block w-full rounded-xl border border-line bg-white px-3 py-2 font-normal" />
    </label>
    {error ? <ErrorText>{error}</ErrorText> : null}
    {saved ? <p role="status" className="text-sm text-muted">저장했어요.</p> : null}
    <div className="flex justify-end"><Button type="button" variant="primary" disabled={loading || saving || !validDmSettings({ tone, guidance })} onClick={() => void save()}>{saving ? "저장 중…" : "설정 저장"}</Button></div>
  </Card>;
}
