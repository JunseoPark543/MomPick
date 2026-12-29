"use client";

import { KIDS_CAFE_DOCUMENT_LABELS, KIDS_CAFE_EXPIRY_DOCUMENTS, label, requiredKidsCafeDocuments } from "@mompick/shared";
import { useState } from "react";

import { Badge, Button, Card, ErrorText, type Tone } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { supabase } from "@/lib/supabase";

import type { CafeDocument, Review } from "./KidsCafeReview";

const KIND_STATE: Record<"checked" | "uploaded" | "missing", { tone: Tone; text: string }> = {
  checked: { tone: "green", text: "확인 완료" },
  uploaded: { tone: "yellow", text: "확인 전" },
  missing: { tone: "gray", text: "아직 없음" },
};

// 입점 확정 후 업체가 올린 서류: 신청 내용과 대조하고 확인 표시를 한다
export default function DocumentsCard({ review, onChanged }: { review: Review; onChanged: () => void }) {
  const { cafe, documents, documentUrls } = review;
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const required = requiredKidsCafeDocuments(cafe);

  function kindState(kind: string): keyof typeof KIND_STATE {
    const docs = documents.filter((d) => d.kind === kind);
    if (docs.some((d) => d.checked_at)) return "checked";
    return docs.length ? "uploaded" : "missing";
  }

  async function update(doc: CafeDocument, patch: { checked_at?: string | null; kind?: string }) {
    setBusyId(doc.id);
    setError("");
    const { error: updateError } = await supabase().from("kids_cafe_documents").update(patch).eq("id", doc.id);
    setBusyId("");
    if (updateError) return setError(updateError.message);
    onChanged();
  }

  const compare = [
    ["상호", `${cafe.name} ${cafe.branch_name}`.trim()],
    ["대표자", cafe.owner_name],
    ["사업자등록번호", cafe.business_number],
    ["주소", cafe.address],
  ];

  return (
    <Card>
      <h2 className="text-lg font-bold">제출 서류</h2>
      <p className="mt-1 text-sm leading-6 text-muted">서류의 상호·주소·만료일을 아래 신청 내용과 대조한 뒤 확인 완료로 바꿔 주세요. 확인한 서류는 업체가 지울 수 없어요.</p>

      <dl className="mt-4 grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1 rounded-xl bg-background px-4 py-3 text-sm">
        {compare.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted">{name}</dt>
            <dd className="min-w-0 break-words font-semibold">{value || "-"}</dd>
          </div>
        ))}
      </dl>

      <ul className="mt-4 flex flex-wrap gap-2" aria-label="필수 서류">
        {required.map((kind) => {
          const state = KIND_STATE[kindState(kind)];
          return (
            <li key={kind} className="flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-semibold">
              {label(KIDS_CAFE_DOCUMENT_LABELS, kind)}
              <Badge tone={state.tone}>{state.text}</Badge>
            </li>
          );
        })}
      </ul>

      <ErrorText>{error}</ErrorText>

      {documents.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          {cafe.seller?.status === "active" ? "아직 올라온 서류가 없어요." : "입점을 확정하면 업체가 서류를 올릴 수 있어요."}
        </p>
      ) : (
        <ul className="mt-4 grid gap-3">
          {documents.map((doc) => {
            const url = documentUrls[doc.path];
            const busy = busyId === doc.id;
            return (
              <li key={doc.id} className="rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <select
                    aria-label="서류 종류"
                    className="rounded-lg border border-line bg-white px-2 py-1.5 text-sm font-semibold"
                    value={doc.kind}
                    disabled={busy}
                    onChange={(e) => update(doc, { kind: e.target.value })}>
                    {Object.entries(KIDS_CAFE_DOCUMENT_LABELS).map(([value, name]) => (
                      <option key={value} value={value}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <Badge tone={doc.checked_at ? "green" : "yellow"}>{doc.checked_at ? "확인 완료" : "확인 전"}</Badge>
                </div>
                <p className="mt-2 break-all text-sm">{doc.file_name || "이름 없는 파일"}</p>
                <p className="mt-1 text-xs text-muted">
                  올린 날 {formatDateTime(doc.created_at)}
                  {doc.expires_on ? ` · 업체가 적은 만료일 ${doc.expires_on}` : ""}
                  {doc.checked_at ? ` · 확인 ${formatDateTime(doc.checked_at)}` : ""}
                </p>
                {!doc.checked_at && KIDS_CAFE_EXPIRY_DOCUMENTS.includes(doc.kind) ? (
                  <p className="mt-1 text-xs text-amber-700">확인한 뒤 &lsquo;안전 정보 확인&rsquo;에 만료일을 적어 주세요.</p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  {url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-semibold hover:bg-background">
                      파일 열기
                    </a>
                  ) : (
                    <span className="px-1 py-1.5 text-sm text-muted">파일을 찾지 못했어요</span>
                  )}
                  {doc.checked_at ? (
                    <Button disabled={busy} onClick={() => update(doc, { checked_at: null })}>
                      확인 취소
                    </Button>
                  ) : (
                    <Button variant="primary" disabled={busy} onClick={() => update(doc, { checked_at: new Date().toISOString() })}>
                      대조 끝 · 확인 완료
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
