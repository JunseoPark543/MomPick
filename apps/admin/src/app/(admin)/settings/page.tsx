"use client";

import { COUPON_KIND_LABELS, FUNDED_BY_LABELS, areGradesVisible, isSterilizationEnabled, label, type Json } from "@mompick/shared";
import { useRef, useState } from "react";

import { Badge, Button, Card, ErrorText, Loading, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { unwrap, useLoad } from "@/lib/useLoad";

type Setting = { key: string; value: Json; description: string };
type Grade = { level: number; name: string; emoji: string; description: string; rule: Json };
type Coupon = {
  id: string;
  name: string;
  kind: string;
  value: number;
  min_order: number;
  grant_level: number | null;
  funded_by: string;
  seller_share_pct: number;
  is_active: boolean;
};

type Data = { settings: Setting[]; grades: Grade[]; coupons: Coupon[] };

const hiddenSettings = new Set([
  ...(!areGradesVisible ? ["early_access_min_level", "early_access_minutes", "used_fee_discount_by_level", "perk_min_level"] : []),
  ...(!isSterilizationEnabled ? ["sterilization_price_per_item"] : []),
]);

// 운영 설정: 설정값 / 등급 조건 / 쿠폰 켜기·끄기 (모두 앱에 바로 반영, 변경은 작업 기록에 남음)
export default function SettingsPage() {
  const [actionError, setActionError] = useState("");
  const [saved, setSaved] = useState("");
  const [toggling, setToggling] = useState<string | null>(null);
  const togglePending = useRef(false);
  const { data, error, loading, reload } = useLoad<Data>(async () => {
    const sb = supabase();
    const [settings, grades, coupons] = await Promise.all([
      sb.from("app_settings").select("key, value, description").order("key"),
      areGradesVisible ? sb.from("grade_levels").select("level, name, emoji, description, rule").order("level") : null,
      sb
        .from("coupon_templates")
        .select("id, name, kind, value, min_order, grant_level, funded_by, seller_share_pct, is_active")
        .order("grant_level"),
    ]);
    return {
      settings: unwrap(settings).filter((s) => !hiddenSettings.has(s.key)),
      grades: grades ? unwrap(grades) : [],
      coupons: unwrap(coupons).filter(
        (c) => (areGradesVisible || c.grant_level === null) && (isSterilizationEnabled || c.kind !== "sterilization_percent"),
      ),
    };
  });

  async function run(action: PromiseLike<{ error: { message: string } | null }>, message: string) {
    setActionError("");
    setSaved("");
    const { error: e } = await action;
    if (e) return setActionError(e.message);
    setSaved(message);
    reload();
  }

  async function toggleFeature(key: string, enabled: boolean, label: string) {
    if (togglePending.current) return;
    togglePending.current = true;
    setToggling(key);
    setActionError("");
    setSaved("");
    try {
      const { data: updated, error: updateError } = await supabase().from("app_settings")
        .update({ value: !enabled }).eq("key", key)
        .eq("value", enabled).select("value").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) throw new Error("설정이 변경됐거나 관리자 권한을 확인할 수 없어요. 다시 불러와 주세요.");
      setSaved(`${label}을 ${enabled ? "껐어요" : "켰어요"}.`);
      reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : `${label} 설정을 저장하지 못했어요.`);
      reload();
    } finally {
      togglePending.current = false;
      setToggling(null);
    }
  }

  function parseJson(text: string): NonNullable<Json> | undefined {
    try {
      const value = JSON.parse(text) as Json;
      if (value === null) {
        setActionError("값을 비워 둘 수 없어요.");
        return undefined;
      }
      return value;
    } catch {
      setActionError("값 형식이 올바르지 않아요. 숫자는 그대로(예: 10), 글자는 따옴표, 목록은 {…} 형식으로 적어 주세요.");
      return undefined;
    }
  }

  const photoSetting = data?.settings.find((item) => item.key === "used_photo_analysis_enabled");
  const photoEnabled = photoSetting?.value === true;
  const photoAvailable = typeof photoSetting?.value === "boolean";
  const ulbebeSetting = data?.settings.find((item) => item.key === "ulbebe_chat_enabled");
  const ulbebeEnabled = ulbebeSetting?.value === true;
  const ulbebeAvailable = typeof ulbebeSetting?.value === "boolean";

  return (
    <>
      <PageTitle title="운영 설정" description="바꾸면 앱에 바로 반영되고, 누가 언제 바꿨는지 작업 기록에 남아요." />
      <ErrorText>{error || actionError}</ErrorText>
      {saved ? <p className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-700">{saved}</p> : null}
      {loading && !data ? <Loading /> : null}

      {data ? (
        <div className="space-y-8">
          <section>
            <h2 className="mb-3 text-lg font-bold">울베베</h2>
            <Card className="flex flex-wrap items-center gap-3 !p-4">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">울베베 대화 도우미</p>
                <p className="mt-1 text-sm text-muted">대화와 물품 사진을 Google Gemini로 보내 답변과 글 작성을 도와요. 끄면 새로운 대화 요청이 중단돼요.</p>
              </div>
              <Badge tone={ulbebeAvailable ? (ulbebeEnabled ? "green" : "gray") : "red"}>
                {ulbebeAvailable ? (ulbebeEnabled ? "사용 중" : "꺼짐") : "설정 확인 필요"}
              </Badge>
              <Button role="switch" aria-label="울베베 대화 도우미" aria-checked={ulbebeEnabled}
                disabled={!ulbebeAvailable || toggling !== null || loading}
                variant={ulbebeEnabled ? "secondary" : "primary"}
                onClick={() => { void toggleFeature("ulbebe_chat_enabled", ulbebeEnabled, "울베베"); }}>
                {toggling === "ulbebe_chat_enabled" ? "변경 중…" : ulbebeEnabled ? "끄기" : "켜기"}
              </Button>
            </Card>
          </section>
          <section>
            <h2 className="mb-3 text-lg font-bold">중고 사진 AI 분석</h2>
            <Card className="flex flex-wrap items-center gap-3 !p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">사진으로 상품 정보 제안</p>
                  <p className="mt-1 text-sm text-muted">회원이 선택한 사진을 Google Gemini로 분석해요. 끄면 새 분석 요청이 중단돼요.</p>
                </div>
                <Badge tone={photoAvailable ? (photoEnabled ? "green" : "gray") : "red"}>
                  {photoAvailable ? (photoEnabled ? "사용 중" : "꺼짐") : "설정 확인 필요"}
                </Badge>
                <Button role="switch" aria-label="중고 사진 AI 분석" aria-checked={photoEnabled}
                  disabled={!photoAvailable || toggling !== null || loading}
                  variant={photoEnabled ? "secondary" : "primary"}
                  onClick={() => { void toggleFeature("used_photo_analysis_enabled", photoEnabled, "중고 사진 AI 분석"); }}>
                  {toggling === "used_photo_analysis_enabled" ? "변경 중…" : photoEnabled ? "끄기" : "켜기"}
                </Button>
            </Card>
          </section>
          <section>
            <h2 className="mb-3 text-lg font-bold">설정값</h2>
            <div className="space-y-2">
              {data.settings.filter((s) => !["used_photo_analysis_enabled", "ulbebe_chat_enabled"].includes(s.key)).map((s) => (
                <SettingRow
                  key={s.key}
                  setting={s}
                  onSave={(text) => {
                    const value = parseJson(text);
                    if (value !== undefined) {
                      run(supabase().from("app_settings").update({ value }).eq("key", s.key), `'${s.key}' 저장했어요.`);
                    }
                  }}
                />
              ))}
            </div>
          </section>

          {areGradesVisible && (
            <section>
              <h2 className="mb-3 text-lg font-bold">등급 조건</h2>
              <p className="mb-3 text-sm text-muted">
                조건 규칙 형식: {"{"}&quot;all&quot;: [...]{"}"} 은 모두 만족, {"{"}&quot;any&quot;: [...]{"}"} 은 하나만 만족. 항목은{" "}
                {"{"}&quot;metric&quot;: &quot;food_orders&quot;, &quot;min&quot;: 1{"}"} 처럼 적어요.
              </p>
              <div className="grid gap-3 lg:grid-cols-2">
                {data.grades.map((g) => (
                  <GradeCard
                    key={g.level}
                    grade={g}
                    onSave={(description, ruleText) => {
                      const rule = parseJson(ruleText);
                      if (rule !== undefined) {
                        run(
                          supabase().from("grade_levels").update({ description, rule }).eq("level", g.level),
                          `Lv.${g.level} ${g.name} 조건을 저장했어요.`,
                        );
                      }
                    }}
                  />
                ))}
              </div>
            </section>
          )}

          {data.coupons.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-bold">쿠폰</h2>
              <div className="space-y-2">
                {data.coupons.map((c) => (
                  <Card key={c.id} className="flex flex-wrap items-center gap-3 !p-4">
                    <Badge tone="brand">{c.grant_level ? `Lv.${c.grant_level}` : "수동"}</Badge>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{c.name}</p>
                      <p className="text-xs text-muted">
                        {label(COUPON_KIND_LABELS, c.kind)} · {c.kind.endsWith("percent") ? `${c.value}%` : `${c.value.toLocaleString()}원`}
                        {c.min_order > 0 ? ` · ${c.min_order.toLocaleString()}원 이상` : ""} · {label(FUNDED_BY_LABELS, c.funded_by)}
                        {c.funded_by !== "platform" ? ` (업체 ${c.seller_share_pct}%)` : ""}
                      </p>
                    </div>
                    <Button
                      variant={c.is_active ? "secondary" : "primary"}
                      onClick={() =>
                        run(
                          supabase().from("coupon_templates").update({ is_active: !c.is_active }).eq("id", c.id),
                          `'${c.name}' 을(를) ${c.is_active ? "껐어요. 새로 지급되지 않아요" : "켰어요"}.`,
                        )
                      }>
                      {c.is_active ? "끄기" : "켜기"}
                    </Button>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : null}
    </>
  );
}

function SettingRow({ setting, onSave }: { setting: Setting; onSave: (text: string) => void }) {
  const [text, setText] = useState(JSON.stringify(setting.value));
  const changed = text !== JSON.stringify(setting.value);
  return (
    <Card className="flex flex-wrap items-center gap-3 !p-4">
      <div className="min-w-0 flex-1">
        <p className="font-mono text-sm font-semibold">{setting.key}</p>
        <p className="text-xs text-muted">{setting.description}</p>
      </div>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="w-64 rounded-lg border border-line px-3 py-1.5 font-mono text-sm"
      />
      <Button variant="primary" disabled={!changed} onClick={() => onSave(text)}>
        저장
      </Button>
    </Card>
  );
}

function GradeCard({ grade, onSave }: { grade: Grade; onSave: (description: string, ruleText: string) => void }) {
  const [description, setDescription] = useState(grade.description);
  const [rule, setRule] = useState(JSON.stringify(grade.rule, null, 2));
  return (
    <Card>
      <p className="mb-2 text-lg font-bold">
        {grade.emoji} Lv.{grade.level} {grade.name}
      </p>
      <label className="text-xs font-semibold text-muted">앱에 보이는 조건 설명</label>
      <input
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        className="mb-2 mt-1 w-full rounded-lg border border-line px-3 py-1.5 text-sm"
      />
      <label className="text-xs font-semibold text-muted">계산 규칙</label>
      <textarea
        value={rule}
        onChange={(e) => setRule(e.target.value)}
        rows={5}
        className="mt-1 w-full rounded-lg border border-line px-3 py-2 font-mono text-xs"
      />
      <Button variant="primary" className="mt-2" onClick={() => onSave(description, rule)}>
        저장
      </Button>
    </Card>
  );
}
