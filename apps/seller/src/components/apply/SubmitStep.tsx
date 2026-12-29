"use client";

import { missingKidsCafeItems, type KidsCafe } from "@mompick/shared";
import { useState } from "react";

import { Check, Field, onlyPhone, SectionTitle, TextInput } from "@/components/fields";
import { Button, ErrorText } from "@/components/ui";
import { friendlyError } from "@/lib/cafe";
import { supabase } from "@/lib/supabase";
import { useLoad } from "@/lib/useLoad";

type Contact = { manager_name: string; manager_phone: string; manager_email: string; emergency_phone: string };

// 7단계: 담당자 연락처(언제든 수정) + 세 가지 동의 + 제출
export default function SubmitStep({
  cafe,
  sellerStatus,
  saveForm,
  onSubmitted,
}: {
  cafe: KidsCafe;
  sellerStatus: string;
  saveForm: () => Promise<boolean>;
  onSubmitted: () => Promise<void>;
}) {
  const { data: loaded, error: loadError } = useLoad<Contact | null>(async () => {
    const { data, error } = await supabase().rpc("get_kids_cafe_contact", { p_cafe: cafe.id });
    if (error) throw new Error("담당자 정보를 불러오지 못했어요.");
    return data[0] ?? null;
  }, [cafe.id]);
  const [edits, setEdits] = useState<Partial<Contact>>({});
  const contact = loaded ? { ...loaded, ...edits } : null;
  const set = (patch: Partial<Contact>) => setEdits((prev) => ({ ...prev, ...patch }));

  const [privacy, setPrivacy] = useState(false);
  const [photoUse, setPhotoUse] = useState(false);
  const [truth, setTruth] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);

  const resubmit = cafe.status === "submitted" && sellerStatus === "rejected";
  const canSubmit = cafe.status === "draft" || resubmit;
  const missing = contact ? missingKidsCafeItems(cafe, contact) : [];

  async function saveContact(): Promise<boolean> {
    if (!contact) return false;
    const { error: rpcError } = await supabase().rpc("save_kids_cafe_contact", {
      p_cafe: cafe.id,
      p_manager_name: contact.manager_name,
      p_manager_phone: contact.manager_phone,
      p_manager_email: contact.manager_email,
      p_emergency_phone: contact.emergency_phone,
    });
    if (rpcError) {
      setError(friendlyError(rpcError, "담당자 정보를 저장하지 못했어요."));
      return false;
    }
    return true;
  }

  async function handleSave() {
    setBusy(true);
    setError("");
    setSaved("");
    if (await saveContact()) setSaved("담당자 정보를 저장했어요.");
    setBusy(false);
  }

  async function handleSubmit() {
    setBusy(true);
    setError("");
    setSaved("");
    if (!(await saveForm()) || !(await saveContact())) return setBusy(false);
    const { error: rpcError } = await supabase().rpc("submit_kids_cafe", {
      p_cafe: cafe.id,
      p_agree_privacy: privacy,
      p_agree_photos: photoUse,
      p_agree_truth: truth,
    });
    if (rpcError) {
      setBusy(false);
      return setError(friendlyError(rpcError, "제출하지 못했어요. 잠시 후 다시 시도해 주세요."));
    }
    await onSubmitted();
  }

  return (
    <>
      <SectionTitle title="담당자·제출" description="담당자 연락처는 맘픽 운영팀만 보며, 공개 후에도 여기서 고칠 수 있어요." />
      <ErrorText>{loadError || error}</ErrorText>
      {saved ? <p className="mb-4 rounded-xl bg-green-50 px-4 py-3 text-[15px] text-green-700">{saved}</p> : null}
      {contact ? (
        <>
          <div className="grid gap-x-4 md:grid-cols-2">
            <Field label="담당자 이름">
              <TextInput value={contact.manager_name} onChange={(e) => set({ manager_name: e.target.value })} maxLength={30} />
            </Field>
            <Field label="담당자 휴대폰">
              <TextInput type="tel" inputMode="tel" value={contact.manager_phone} onChange={(e) => set({ manager_phone: onlyPhone(e.target.value) })} />
            </Field>
            <Field label="담당자 이메일">
              <TextInput type="email" value={contact.manager_email} onChange={(e) => set({ manager_email: e.target.value })} maxLength={100} />
            </Field>
            <Field label="사고 발생 시 연락처" optional hint="입점 확정 후 꼭 받는 항목이에요.">
              <TextInput type="tel" inputMode="tel" value={contact.emergency_phone} onChange={(e) => set({ emergency_phone: onlyPhone(e.target.value) })} />
            </Field>
          </div>
          <Button type="button" size="md" className="mb-6 min-h-12 w-full" disabled={busy} onClick={handleSave}>
            담당자 정보만 저장
          </Button>
        </>
      ) : null}

      {canSubmit ? (
        <div className="border-t border-line pt-6">
          <h3 className="mb-2 text-lg font-bold">{resubmit ? "보완한 신청서 다시 제출" : "신청서 제출"}</h3>
          {missing.length ? (
            <p className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-[15px] leading-6 text-amber-900">
              아직 비어 있는 필수 항목: {missing.join(", ")}
            </p>
          ) : (
            <p className="mb-4 text-[15px] text-muted">필수 항목을 모두 채웠어요. 아래 내용을 확인하고 제출해 주세요.</p>
          )}
          <div className="mb-5 grid gap-2">
            <Check checked={privacy} onChange={setPrivacy}>
              [필수] 입점 검토와 운영 연락을 위해 담당자 이름·휴대폰·이메일을 수집·이용하는 데 동의합니다.
            </Check>
            <Check checked={photoUse} onChange={setPhotoUse}>
              [필수] 올린 사진을 맘픽에서 업체 소개에 쓰는 데 동의하며, 사진을 쓸 권리가 있습니다.
            </Check>
            <Check checked={truth} onChange={setTruth}>
              [필수] 입력한 정보가 사실이며, 사업자 정보(상호·대표자명·사업자등록번호·주소·전화)를 상세 화면에 공개하는 데 동의합니다.
            </Check>
          </div>
          <Button
            type="button"
            variant="primary"
            size="md"
            className="min-h-12 w-full text-lg"
            disabled={busy || !contact || missing.length > 0 || !privacy || !photoUse || !truth}
            onClick={handleSubmit}>
            {busy ? "제출하는 중…" : resubmit ? "다시 제출하기" : "제출하기"}
          </Button>
          <p className="mt-2 text-center text-sm text-muted">제출 후에도 운영팀 검토가 끝날 때까지 신청서를 고칠 수 있어요.</p>
        </div>
      ) : null}
    </>
  );
}
