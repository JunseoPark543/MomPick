"use client";

import type { Benefit } from "@mompick/shared";

import type { StepProps } from "@/components/apply/form";
import { Field, SectionTitle, TextInput } from "@/components/fields";

// 6단계(선택): 맘픽 회원 혜택. 기간이 끝나면 부모 화면에서 자동으로 숨겨진다.
export default function BenefitStep({ form, set, disabled }: StepProps) {
  const b = form.benefit;
  const setBenefit = (patch: Partial<Benefit>) => set({ benefit: { ...b, ...patch } });

  return (
    <>
      <SectionTitle title="맘픽 회원 혜택" description="선택 항목이에요. 혜택이 있으면 상세 화면에 따로 보여 줘요." />
      <div className="mb-5 grid grid-cols-2 gap-2">
        {[
          { on: false, text: "혜택 없음" },
          { on: true, text: "혜택 있음" },
        ].map((option) => (
          <label
            key={option.text}
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-line bg-white text-[15px] font-semibold has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand">
            <input
              type="radio"
              name="benefit"
              checked={form.benefit_on === option.on}
              onChange={() => set({ benefit_on: option.on })}
              disabled={disabled}
              className="sr-only"
            />
            {option.text}
          </label>
        ))}
      </div>
      {form.benefit_on ? (
        <>
          <Field label="혜택 내용" hint="예: 맘픽 화면을 보여 주면 보호자 음료 1잔 무료">
            <TextInput value={b.content} onChange={(e) => setBenefit({ content: e.target.value })} maxLength={100} disabled={disabled} />
          </Field>
          <div className="grid gap-x-4 sm:grid-cols-2">
            <Field label="시작일" optional>
              <TextInput type="date" value={b.startsOn} onChange={(e) => setBenefit({ startsOn: e.target.value })} disabled={disabled} />
            </Field>
            <Field label="종료일" optional hint="끝나는 날이 지나면 자동으로 숨겨요.">
              <TextInput type="date" value={b.endsOn} onChange={(e) => setBenefit({ endsOn: e.target.value })} disabled={disabled} />
            </Field>
          </div>
          <Field label="사용 방법" optional hint="예: 결제할 때 맘픽 상세 화면을 보여 주세요">
            <TextInput value={b.howToUse} onChange={(e) => setBenefit({ howToUse: e.target.value })} maxLength={200} disabled={disabled} />
          </Field>
          <Field label="제외 조건" optional hint="예: 주말·공휴일 제외, 다른 할인과 중복 불가">
            <TextInput value={b.exclusions} onChange={(e) => setBenefit({ exclusions: e.target.value })} maxLength={200} disabled={disabled} />
          </Field>
        </>
      ) : null}
    </>
  );
}
