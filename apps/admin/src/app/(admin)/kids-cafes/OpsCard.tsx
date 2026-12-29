"use client";

import { useState, type ReactNode } from "react";

import { Button, Card, ErrorText } from "@/components/ui";
import { PROMOTION_TERMS_TEMPLATE } from "@/lib/kidsCafe";
import { supabase } from "@/lib/supabase";

import type { Review } from "./KidsCafeReview";

const INPUT = "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm";

function Field({ id, title, hint, children }: { id: string; title: string; hint: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-semibold">
        {title}
      </label>
      <div className="text-xs leading-5 text-muted">{hint}</div>
      {children}
    </div>
  );
}

// "37.4979, 127.0276" → 위도·경도. 비우면 둘 다 null
function parseCoords(text: string): { latitude: number | null; longitude: number | null } | null {
  const trimmed = text.trim();
  if (!trimmed) return { latitude: null, longitude: null };
  const parts = trimmed.split(/[\s,]+/).map(Number);
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) return null;
  const [latitude, longitude] = parts;
  if (latitude < 33 || latitude > 39 || longitude < 124 || longitude > 132) return null;
  return { latitude, longitude };
}

// 운영팀이 채우는 칸: 상단 안내, 위치 좌표, 상호 홍보 합의, 운영자 메모
export default function OpsCard({ review, onChanged }: { review: Review; onChanged: () => void }) {
  const { cafe, priv } = review;
  const savedCoords = cafe.latitude !== null && cafe.longitude !== null ? `${cafe.latitude}, ${cafe.longitude}` : "";
  const [notice, setNotice] = useState(cafe.notice);
  const [coords, setCoords] = useState(savedCoords);
  const [terms, setTerms] = useState(priv?.promotion_terms ?? "");
  const [memo, setMemo] = useState(priv?.admin_note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const position = parseCoords(coords);
  const cafeDirty = notice.trim() !== cafe.notice || !position || position.latitude !== cafe.latitude || position.longitude !== cafe.longitude;
  const privDirty = terms.trim() !== (priv?.promotion_terms ?? "") || memo.trim() !== (priv?.admin_note ?? "");
  const termsChangedAfterConfirm = !!cafe.owner_confirmed_at && !!priv?.promotion_terms && terms.trim() !== priv.promotion_terms;
  const mapQuery = encodeURIComponent(cafe.address || `${cafe.name} ${cafe.branch_name}`);

  async function save() {
    setError("");
    setSaved("");
    if (!position) return setError("좌표는 '37.4979, 127.0276'처럼 위도와 경도를 쉼표로 나눠 적어 주세요.");
    setBusy(true);
    const sb = supabase();
    if (cafeDirty) {
      const { error: cafeError } = await sb
        .from("kids_cafes")
        .update({ notice: notice.trim(), ...position })
        .eq("id", cafe.id);
      if (cafeError) {
        setBusy(false);
        return setError(cafeError.message);
      }
    }
    if (privDirty) {
      const { error: privError } = await sb
        .from("kids_cafe_private")
        .update({ promotion_terms: terms.trim(), admin_note: memo.trim() })
        .eq("cafe_id", cafe.id);
      if (privError) {
        setBusy(false);
        return setError(privError.message);
      }
    }
    setBusy(false);
    setNotice(notice.trim());
    setTerms(terms.trim());
    setMemo(memo.trim());
    setSaved("저장했어요.");
    onChanged();
  }

  return (
    <Card>
      <h2 className="text-lg font-bold">운영팀 입력</h2>
      <div className="mt-4 grid gap-5">
        <Field id="cafe-notice" title="상단 안내" hint="임시 휴무 같은 안내예요. 부모 화면 맨 위에 보여요. 없으면 비워 두세요.">
          <input
            id="cafe-notice"
            className={INPUT}
            maxLength={200}
            value={notice}
            onChange={(e) => setNotice(e.target.value)}
            placeholder="예: 1월 1일은 임시 휴무예요."
          />
        </Field>

        <Field
          id="cafe-coords"
          title="위치 좌표 (위도, 경도)"
          hint={
            <>
              가까운 순 정렬과 지도에 써요. 구글 지도에서 매장을 오른쪽 클릭하면 나오는 숫자를 붙여 넣어 주세요.{" "}
              <a className="font-semibold text-foreground underline" href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`} target="_blank" rel="noopener noreferrer">
                구글 지도에서 주소 찾기
              </a>
            </>
          }>
          <input id="cafe-coords" className={INPUT} inputMode="decimal" value={coords} onChange={(e) => setCoords(e.target.value)} placeholder="37.4979, 127.0276" />
        </Field>

        <Field
          id="cafe-terms"
          title="상호 홍보 합의"
          hint="업체가 공개 전에 신청 현황 화면에서 읽고 확인해요. 무료 소개·수수료 없음·예약은 업체에서 진행한다는 점이 들어가야 해요.">
          <textarea id="cafe-terms" className={INPUT} rows={8} maxLength={2000} value={terms} onChange={(e) => setTerms(e.target.value)} />
          {!terms.trim() ? (
            <div>
              <Button type="button" onClick={() => setTerms(PROMOTION_TERMS_TEMPLATE)}>
                기본 문구 넣기
              </Button>
              <span className="ml-2 text-xs text-muted">넣은 뒤 이 업체와 정한 내용으로 고쳐 주세요.</span>
            </div>
          ) : null}
          {termsChangedAfterConfirm ? (
            <p className="text-xs font-semibold text-amber-700">업체가 이미 확인한 합의예요. 내용을 바꾸면 업체에 따로 알려 주세요.</p>
          ) : null}
        </Field>

        <Field id="cafe-memo" title="운영자 메모" hint="업체에게 보이지 않아요. 통화 내용, 대조 결과 등을 적어 두세요.">
          <textarea id="cafe-memo" className={INPUT} rows={3} maxLength={2000} value={memo} onChange={(e) => setMemo(e.target.value)} />
        </Field>
      </div>

      <div className="mt-5">
        <ErrorText>{error}</ErrorText>
        {saved && !cafeDirty && !privDirty ? <p className="mb-3 text-sm font-semibold text-green-700">{saved}</p> : null}
        <Button variant="primary" size="md" disabled={busy || (!cafeDirty && !privDirty)} onClick={save}>
          {busy ? "저장 중…" : cafeDirty || privDirty ? "운영팀 입력 저장" : "저장됨"}
        </Button>
      </div>
    </Card>
  );
}
