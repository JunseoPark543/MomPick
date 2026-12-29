"use client";

import { seoulToday } from "@mompick/shared";
import { useState, type ReactNode } from "react";

import { Button, Card, ErrorText } from "@/components/ui";
import { supabase } from "@/lib/supabase";

import type { Review } from "./KidsCafeReview";

const INPUT = "rounded-lg border border-line bg-white px-3 py-2 text-sm disabled:bg-background disabled:text-muted";

function Row({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-sm font-semibold">{title}</p>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {hint ? <div className="text-xs leading-5 text-muted">{hint}</div> : null}
    </div>
  );
}

// 안전검사·보험 확인과 만료일, 정보 확인 날짜 (공개 조건에 쓰인다)
export default function SafetyCard({ review, onChanged }: { review: Review; onChanged: () => void }) {
  const { cafe, documents } = review;
  const [inspection, setInspection] = useState(cafe.inspection_status);
  const [inspectionUntil, setInspectionUntil] = useState(cafe.inspection_expires_at ?? "");
  const [insurance, setInsurance] = useState(cafe.insurance_status);
  const [insuranceUntil, setInsuranceUntil] = useState(cafe.insurance_expires_at ?? "");
  const [verifiedAt, setVerifiedAt] = useState(cafe.verified_at ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const today = seoulToday();

  // 업체가 서류를 올리며 적은 만료일 (가장 최근 것)
  const docDate = (kind: string) => [...documents].reverse().find((d) => d.kind === kind && d.expires_on)?.expires_on ?? null;
  const inspectionDocDate = docDate("inspection_certificate");
  const insuranceDocDate = docDate("insurance_policy");

  // 확인 완료일 때만 만료일을 남긴다
  const values = {
    inspection_status: inspection,
    inspection_expires_at: inspection === "verified" ? inspectionUntil || null : null,
    insurance_status: insurance,
    insurance_expires_at: insurance === "verified" ? insuranceUntil || null : null,
    verified_at: verifiedAt || null,
  };
  const dirty =
    values.inspection_status !== cafe.inspection_status ||
    values.inspection_expires_at !== cafe.inspection_expires_at ||
    values.insurance_status !== cafe.insurance_status ||
    values.insurance_expires_at !== cafe.insurance_expires_at ||
    values.verified_at !== cafe.verified_at;
  const pastDates = [values.inspection_expires_at, values.insurance_expires_at].some((d) => d && d < today);

  async function save() {
    setError("");
    setNotice("");
    if (values.inspection_status === "verified" && !values.inspection_expires_at) return setError("안전검사 만료일을 적어 주세요.");
    if (values.insurance_status === "verified" && !values.insurance_expires_at) return setError("보험 만료일을 적어 주세요.");
    if (values.verified_at && values.verified_at > today) return setError("정보 확인 날짜는 오늘이나 지난 날짜로 적어 주세요.");
    if (pastDates && !window.confirm("이미 지난 만료일이 있어요. 이대로 저장하면 부모 화면에 보이지 않아요. 저장할까요?")) return;
    setBusy(true);
    const { error: saveError } = await supabase().from("kids_cafes").update(values).eq("id", cafe.id);
    setBusy(false);
    if (saveError) return setError(saveError.message);
    setNotice("저장했어요.");
    onChanged();
  }

  return (
    <Card>
      <h2 className="text-lg font-bold">안전 정보 확인</h2>
      <p className="mt-1 text-sm leading-6 text-muted">
        서류를 보고 확인한 내용만 적어요. 부모 화면에는 &lsquo;업체가 제출한 서류를 기준으로 표시하며, 시설의 안전을 보증하지 않습니다.&rsquo;와 함께
        보여요.
        {cafe.status === "published" ? " 공개 중이라 저장하면 바로 반영돼요." : ""}
      </p>

      <div className="mt-4 grid gap-5">
        <Row
          title="놀이시설 안전검사"
          hint={
            <>
              {cafe.play_facilities.length
                ? `신청서의 놀이시설: ${cafe.play_facilities.join(", ")}`
                : "신청서에 놀이시설이 없어요. 검사 대상 시설이 없으면 '해당 없음'으로 두세요."}
              {inspectionDocDate ? (
                <span className="ml-1">
                  · 업체가 적은 만료일 {inspectionDocDate}
                  {inspection === "verified" && inspectionUntil !== inspectionDocDate ? (
                    <button type="button" className="ml-1 font-semibold text-foreground underline" onClick={() => setInspectionUntil(inspectionDocDate)}>
                      이 날짜 쓰기
                    </button>
                  ) : null}
                </span>
              ) : null}
            </>
          }>
          <select aria-label="안전검사 확인 상태" className={INPUT} value={inspection} onChange={(e) => setInspection(e.target.value)}>
            <option value="pending">확인 중</option>
            <option value="verified">확인 완료</option>
            <option value="not_applicable">해당 없음 (검사 대상 시설 없음)</option>
          </select>
          <input
            type="date"
            aria-label="안전검사 만료일"
            className={INPUT}
            disabled={inspection !== "verified"}
            value={inspection === "verified" ? inspectionUntil : ""}
            onChange={(e) => setInspectionUntil(e.target.value)}
          />
        </Row>

        <Row
          title="보험"
          hint={
            insuranceDocDate ? (
              <span>
                업체가 적은 만료일 {insuranceDocDate}
                {insurance === "verified" && insuranceUntil !== insuranceDocDate ? (
                  <button type="button" className="ml-1 font-semibold text-foreground underline" onClick={() => setInsuranceUntil(insuranceDocDate)}>
                    이 날짜 쓰기
                  </button>
                ) : null}
              </span>
            ) : (
              "보험증권이 올라오면 만료일을 대조해 주세요."
            )
          }>
          <select aria-label="보험 확인 상태" className={INPUT} value={insurance} onChange={(e) => setInsurance(e.target.value)}>
            <option value="pending">확인 중</option>
            <option value="verified">확인 완료</option>
          </select>
          <input
            type="date"
            aria-label="보험 만료일"
            className={INPUT}
            disabled={insurance !== "verified"}
            value={insurance === "verified" ? insuranceUntil : ""}
            onChange={(e) => setInsuranceUntil(e.target.value)}
          />
        </Row>

        <Row
          title="정보 확인 날짜"
          hint="서류를 신청 내용(상호·주소·만료일)과 대조하거나, 요금·영업시간을 다시 확인한 날이에요. 부모 화면에 함께 보여요. 3개월마다 다시 확인해요.">
          <input type="date" aria-label="정보 확인 날짜" className={INPUT} max={today} value={verifiedAt} onChange={(e) => setVerifiedAt(e.target.value)} />
          <Button type="button" onClick={() => setVerifiedAt(today)} disabled={verifiedAt === today}>
            오늘로
          </Button>
        </Row>
      </div>

      <div className="mt-5">
        <ErrorText>{error}</ErrorText>
        {notice && !dirty ? <p className="mb-3 text-sm font-semibold text-green-700">{notice}</p> : null}
        <Button variant="primary" size="md" disabled={busy || !dirty} onClick={save}>
          {busy ? "저장 중…" : dirty ? "안전 정보 저장" : "저장됨"}
        </Button>
      </div>
    </Card>
  );
}
