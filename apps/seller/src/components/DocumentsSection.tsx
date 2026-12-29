"use client";

import { KIDS_CAFE_DOCUMENT_BUCKET, KIDS_CAFE_DOCUMENT_LABELS, type KidsCafe } from "@mompick/shared";
import { useState, type FormEvent } from "react";

import { Field, TextInput } from "@/components/fields";
import { Badge, Button, Card, ErrorText } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { unwrap, useLoad } from "@/lib/useLoad";

type Doc = { id: string; kind: string; file_name: string; expires_on: string | null; checked_at: string | null; created_at: string };

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
// 만료일을 공개 조건에 쓰는 서류
const NEEDS_EXPIRY = new Set(["inspection_certificate", "insurance_policy"]);

// 이 업체가 내야 하는 서류 (놀이시설·음식 판매 여부에 따라)
function requiredKinds(cafe: KidsCafe): string[] {
  const kinds = ["business_registration", "business_report", "insurance_policy"];
  if (cafe.play_facilities.length) kinds.splice(2, 0, "inspection_certificate");
  if (cafe.food_info) kinds.push("food_permit");
  return kinds;
}

// 입점 확정 후 서류: 비공개 저장소에 올리고, 운영팀이 신청 내용과 대조한다
export default function DocumentsSection({ cafe }: { cafe: KidsCafe }) {
  const { data: docs, error: loadError, reload } = useLoad<Doc[]>(async () => {
    const res = await supabase()
      .from("kids_cafe_documents")
      .select("id, kind, file_name, expires_on, checked_at, created_at")
      .eq("cafe_id", cafe.id)
      .order("created_at");
    return unwrap(res);
  }, [cafe.id]);

  const [kind, setKind] = useState("business_registration");
  const [expiresOn, setExpiresOn] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  const required = requiredKinds(cafe);
  const submitted = new Set((docs ?? []).map((d) => d.kind));

  async function upload(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!file) return setError("올릴 파일을 골라 주세요.");
    const ext = TYPES[file.type];
    if (!ext) return setError("PDF 또는 사진(JPG·PNG·WEBP) 파일만 올릴 수 있어요.");
    if (file.size > MAX_BYTES) return setError("파일은 10MB까지 올릴 수 있어요.");
    if (NEEDS_EXPIRY.has(kind) && !expiresOn) return setError("만료일을 적어 주세요.");

    setUploading(true);
    const sb = supabase();
    const path = `${cafe.id}/${crypto.randomUUID()}.${ext}`;
    const { error: upError } = await sb.storage.from(KIDS_CAFE_DOCUMENT_BUCKET).upload(path, file, { contentType: file.type });
    if (upError) {
      setUploading(false);
      return setError("파일을 올리지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
    const { error: rowError } = await sb.from("kids_cafe_documents").insert({
      cafe_id: cafe.id,
      kind,
      path,
      file_name: file.name.slice(0, 120),
      expires_on: expiresOn || null,
    });
    setUploading(false);
    if (rowError) {
      await sb.storage.from(KIDS_CAFE_DOCUMENT_BUCKET).remove([path]);
      return setError("서류를 등록하지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
    setFile(null);
    setExpiresOn("");
    setInputKey((k) => k + 1);
    reload();
  }

  async function remove(doc: Doc) {
    if (!window.confirm(`${KIDS_CAFE_DOCUMENT_LABELS[doc.kind]} 파일을 지울까요?`)) return;
    setError("");
    const sb = supabase();
    const { data, error: delError } = await sb.from("kids_cafe_documents").delete().eq("id", doc.id).select("path");
    if (delError || !data?.length) return setError("지우지 못했어요. 운영팀이 확인한 서류는 지울 수 없어요.");
    await sb.storage.from(KIDS_CAFE_DOCUMENT_BUCKET).remove([data[0].path]);
    reload();
  }

  return (
    <Card className="mb-4">
      <h2 className="text-lg font-bold">서류 제출</h2>
      <p className="mt-1 text-[15px] text-muted">
        서류는 맘픽 운영팀만 봐요. 상호·주소·만료일을 신청 내용과 대조한 뒤 페이지를 공개해요.
      </p>
      <p className="mt-2 rounded-xl bg-amber-50 px-4 py-3 text-[15px] font-semibold text-amber-800">
        주민등록번호 뒷자리는 가리고 올려 주세요.
      </p>

      <ul className="mt-4 space-y-1.5 text-[15px]">
        {required.map((k) => (
          <li key={k} className="flex items-center gap-2">
            <span className={submitted.has(k) ? "text-green-700" : "text-muted"}>{submitted.has(k) ? "✓" : "○"}</span>
            {KIDS_CAFE_DOCUMENT_LABELS[k]}
          </li>
        ))}
      </ul>
      {cafe.play_facilities.length === 0 ? (
        <p className="mt-2 text-sm text-muted">놀이시설이 있다면 신청서에 적고 안전검사 합격증도 올려 주세요.</p>
      ) : null}

      <ErrorText>{loadError || error}</ErrorText>

      {docs && docs.length > 0 ? (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
          {docs.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold">{KIDS_CAFE_DOCUMENT_LABELS[d.kind] ?? d.kind}</p>
                <p className="truncate text-sm text-muted">
                  {d.file_name}
                  {d.expires_on ? ` · 만료 ${d.expires_on}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={d.checked_at ? "green" : "gray"}>{d.checked_at ? "운영팀 확인" : "확인 전"}</Badge>
                {!d.checked_at ? (
                  <Button variant="ghost" onClick={() => remove(d)}>
                    지우기
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <form onSubmit={upload} className="mt-5 border-t border-line pt-5">
        <Field label="서류 종류">
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className="w-full rounded-xl border border-line bg-white px-3.5 py-3 text-base">
            {Object.entries(KIDS_CAFE_DOCUMENT_LABELS).map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </Field>
        {NEEDS_EXPIRY.has(kind) ? (
          <Field label="만료일" hint="서류에 적힌 유효기간 마지막 날이에요. 만료 한 달 전에 새 서류를 요청드려요.">
            <TextInput type="date" value={expiresOn} onChange={(e) => setExpiresOn(e.target.value)} required />
          </Field>
        ) : null}
        <Field label="파일" hint="PDF 또는 사진, 10MB까지">
          <input
            key={inputKey}
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-[15px]"
          />
        </Field>
        <Button variant="primary" size="md" className="min-h-12 w-full" disabled={uploading}>
          {uploading ? "올리는 중…" : "서류 올리기"}
        </Button>
      </form>
    </Card>
  );
}
