"use client";

import { KIDS_CAFE_CONTACT_EMAIL, KIDS_CAFE_MIN_PHOTOS, parseHours, parsePrices, WEEK_DAYS, type KidsCafe } from "@mompick/shared";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import BasicStep from "@/components/apply/BasicStep";
import BenefitStep from "@/components/apply/BenefitStep";
import { fromCafe, toUpdate, type CafeForm, type SetForm } from "@/components/apply/form";
import PhotoStep from "@/components/apply/PhotoStep";
import PriceStep from "@/components/apply/PriceStep";
import RefundStep from "@/components/apply/RefundStep";
import RulesStep from "@/components/apply/RulesStep";
import SubmitStep from "@/components/apply/SubmitStep";
import { Button, ErrorText, Loading } from "@/components/ui";
import { friendlyError, isEditable, useCafe, type CafeSeller } from "@/lib/cafe";
import { supabase } from "@/lib/supabase";

const STEPS = ["기본 정보", "요금·영업시간", "이용 기준·시설", "환불·사업자", "사진", "맘픽 혜택", "담당자·제출"] as const;

// 저장된 신청서 기준으로 단계별 필수 항목을 다 채웠는지 (null = 선택 단계)
function stepDone(cafe: KidsCafe, index: number): boolean | null {
  switch (index) {
    case 0:
      return !!(cafe.summary && cafe.neighborhood_code && cafe.address && cafe.phone);
    case 1:
      return parsePrices(cafe.prices).child !== null && cafe.base_minutes !== null && WEEK_DAYS.some(({ key }) => parseHours(cafe.opening_hours).days[key]);
    case 2:
      return cafe.min_months !== null && cafe.max_months !== null && !!cafe.guardian_rule && !!cafe.parking_type;
    case 3:
      return !!((cafe.refund_info || cafe.refund_url) && cafe.owner_name && cafe.business_number);
    case 4:
      return cafe.photos.length >= KIDS_CAFE_MIN_PHOTOS;
    default:
      return null;
  }
}

// 단계별 입점 신청서
export default function ApplyView() {
  const router = useRouter();
  const { cafe, seller, reload } = useCafe();

  useEffect(() => {
    if (!cafe) router.replace("/my");
  }, [cafe, router]);

  if (!cafe || !seller) return <Loading />;
  return <ApplyForm key={cafe.id} cafe={cafe} seller={seller} reload={reload} />;
}

function ApplyForm({ cafe, seller, reload }: { cafe: KidsCafe; seller: CafeSeller; reload: () => Promise<void> }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<CafeForm>(() => fromCafe(cafe));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const editable = isEditable(cafe);

  const set: SetForm = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setDirty(true);
    setNotice("");
  };

  // 저장하지 않고 나가려 하면 브라우저가 한 번 묻는다
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save(): Promise<boolean> {
    if (!dirty || !editable) return true;
    const result = toUpdate(form);
    if ("error" in result) {
      setError(result.error);
      return false;
    }
    setSaving(true);
    setError("");
    const { error: saveError } = await supabase().from("kids_cafes").update(result.values).eq("id", cafe.id);
    setSaving(false);
    if (saveError) {
      setError(friendlyError(saveError, "저장하지 못했어요. 입력한 내용을 확인해 주세요."));
      return false;
    }
    setDirty(false);
    await reload();
    return true;
  }

  async function goTo(next: number) {
    if (next === step) return;
    if (await save()) {
      setStep(next);
      setNotice("");
      window.scrollTo({ top: 0 });
    }
  }

  async function saveNow() {
    if (await save()) setNotice("저장했어요.");
  }

  const stepProps = { form, set, disabled: !editable };
  const isLast = step === STEPS.length - 1;

  return (
    <>
      <div className="mb-4">
        <p className="text-sm font-semibold text-brand">입점 신청서</p>
        <h1 className="mt-1 text-2xl font-bold">
          {cafe.name} {cafe.branch_name}
        </h1>
      </div>

      <nav className="-mx-4 mb-5 flex gap-1.5 overflow-x-auto px-4 pb-1 md:flex-wrap md:overflow-visible" aria-label="신청서 단계">
        {STEPS.map((label, i) => {
          const done = stepDone(cafe, i);
          return (
            <button
              key={label}
              type="button"
              onClick={() => goTo(i)}
              aria-current={i === step ? "step" : undefined}
              className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold ${
                i === step ? "border-brand bg-brand text-white" : "border-line bg-white text-foreground"
              }`}>
              <span>{i + 1}</span>
              {label}
              {done === true ? <span className={i === step ? "text-white" : "text-green-600"}>✓</span> : null}
              {done === null && i === 5 ? <span className={i === step ? "text-white/80" : "text-muted"}>선택</span> : null}
            </button>
          );
        })}
      </nav>

      {!editable ? (
        <p className="mb-4 rounded-xl bg-background px-4 py-3 text-[15px] leading-6">
          공개 단계로 넘어가 신청서를 직접 고칠 수 없어요. 바꿀 내용은{" "}
          <a className="font-semibold underline" href={`mailto:${KIDS_CAFE_CONTACT_EMAIL}?subject=${encodeURIComponent("키즈카페 정보 수정 요청")}`}>
            운영팀 메일
          </a>
          로 보내 주세요. 담당자 연락처는 마지막 단계에서 고칠 수 있어요.
        </p>
      ) : null}
      <ErrorText>{error}</ErrorText>

      <section className="rounded-2xl border border-line bg-white p-5 md:p-7">
        {step === 0 ? <BasicStep {...stepProps} /> : null}
        {step === 1 ? <PriceStep {...stepProps} /> : null}
        {step === 2 ? <RulesStep {...stepProps} /> : null}
        {step === 3 ? <RefundStep {...stepProps} /> : null}
        {step === 4 ? <PhotoStep cafe={cafe} disabled={!editable} onChanged={reload} /> : null}
        {step === 5 ? <BenefitStep {...stepProps} /> : null}
        {step === 6 ? (
          <SubmitStep
            cafe={cafe}
            sellerStatus={seller.status}
            saveForm={save}
            onSubmitted={async () => {
              await reload();
              router.push("/my");
            }}
          />
        ) : null}
      </section>

      <div className="sticky bottom-0 -mx-4 mt-4 border-t border-line bg-background/95 px-4 py-3 backdrop-blur">
        {notice ? <p className="mb-2 text-center text-sm font-semibold text-green-700">{notice}</p> : null}
        <div className="flex gap-2">
          <Button
            type="button"
            size="md"
            className={`min-h-12 whitespace-nowrap ${isLast ? "flex-1" : "shrink-0"}`}
            disabled={step === 0 || saving}
            onClick={() => goTo(step - 1)}>
            이전
          </Button>
          {editable && step !== 4 && !isLast ? (
            <Button type="button" size="md" className="min-h-12 shrink-0 whitespace-nowrap" disabled={saving || !dirty} onClick={saveNow}>
              {saving ? "저장 중…" : dirty ? "저장" : "저장됨"}
            </Button>
          ) : null}
          {!isLast ? (
            <Button type="button" variant="primary" size="md" className="min-h-12 flex-1 whitespace-nowrap" disabled={saving} onClick={() => goTo(step + 1)}>
              {editable ? "저장하고 다음" : "다음"}
            </Button>
          ) : null}
        </div>
      </div>
    </>
  );
}
