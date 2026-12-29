"use client";

import { formatAgeRange, KIDS_CAFE_PARKING_LABELS } from "@mompick/shared";

import { splitFacilities, type StepProps } from "@/components/apply/form";
import { Check, Field, SectionTitle, TextArea, TextInput } from "@/components/fields";

const months = (value: string) => value.replace(/[^0-9]/g, "").slice(0, 3);

// 3단계: 이용 월령·보호자 기준, 놀이 공간·편의시설·주차, 음식·단체 이용
export default function RulesStep({ form, set, disabled }: StepProps) {
  const min = form.min_months === "" ? null : Number(form.min_months);
  const max = form.max_months === "" ? null : Number(form.max_months);
  const facilities = splitFacilities(form.play_facilities);

  return (
    <>
      <SectionTitle title="이용 기준·시설" description="부모가 필터로 찾는 항목이 들어 있어요. 아는 만큼 정확히 적어 주세요." />
      <div className="grid gap-x-4 md:grid-cols-2">
        <Field label="이용 월령 (시작)" hint="개월 수. 만 나이 × 12 (예: 만 7세 = 84개월)">
          <TextInput inputMode="numeric" value={form.min_months} onChange={(e) => set({ min_months: months(e.target.value) })} placeholder="0" disabled={disabled} />
        </Field>
        <Field label="이용 월령 (끝)" hint={min !== null && max !== null ? `부모에게 '${formatAgeRange(min, max)}'로 보여요.` : undefined}>
          <TextInput inputMode="numeric" value={form.max_months} onChange={(e) => set({ max_months: months(e.target.value) })} placeholder="84" disabled={disabled} />
        </Field>
      </div>
      <Field label="키 기준" optional hint="예: 키 130cm 이하">
        <TextInput value={form.height_rule} onChange={(e) => set({ height_rule: e.target.value })} maxLength={200} disabled={disabled} />
      </Field>
      <Field label="보호자 동반 기준" hint="예: 아이 1명당 보호자 1명 이상 함께 입장">
        <TextInput value={form.guardian_rule} onChange={(e) => set({ guardian_rule: e.target.value })} maxLength={300} disabled={disabled} />
      </Field>
      <Field label="준비물" optional hint="예: 아이·보호자 양말 필수">
        <TextInput value={form.supplies} onChange={(e) => set({ supplies: e.target.value })} maxLength={300} disabled={disabled} />
      </Field>

      <h3 className="mb-2 text-[15px] font-bold">시설</h3>
      <div className="mb-5 grid gap-2 sm:grid-cols-2">
        <Check checked={form.has_infant_zone} onChange={(v) => set({ has_infant_zone: v })} disabled={disabled}>
          영아 전용 공간이 있어요
        </Check>
        <Check checked={form.has_nursing_room} onChange={(v) => set({ has_nursing_room: v })} disabled={disabled}>
          수유실이 있어요
        </Check>
        <Check checked={form.has_diaper_table} onChange={(v) => set({ has_diaper_table: v })} disabled={disabled}>
          기저귀 교환대가 있어요
        </Check>
        <Check checked={form.has_stroller_storage} onChange={(v) => set({ has_stroller_storage: v })} disabled={disabled}>
          유모차를 맡길 수 있어요
        </Check>
      </div>

      <h3 className="mb-2 text-[15px] font-bold">주차</h3>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {Object.entries(KIDS_CAFE_PARKING_LABELS).map(([value, text]) => (
          <label
            key={value}
            className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-line bg-white px-2 text-center text-[15px] font-semibold has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:text-brand">
            <input
              type="radio"
              name="parking"
              value={value}
              checked={form.parking_type === value}
              onChange={() => set({ parking_type: value })}
              disabled={disabled}
              className="sr-only"
            />
            {text}
          </label>
        ))}
      </div>
      <Field label="주차 안내" optional hint="예: 건물 지하 2시간 무료, 이후 10분당 500원">
        <TextInput value={form.parking_note} onChange={(e) => set({ parking_note: e.target.value })} maxLength={200} disabled={disabled} />
      </Field>

      <Field
        label="놀이시설 종류"
        optional
        hint={facilities.length ? `${facilities.join(" · ")} (${facilities.length}/12)` : "쉼표로 나눠 적어 주세요. 예: 볼풀, 미끄럼틀, 트램펄린. 놀이시설이 있으면 안전검사 합격증을 함께 받아요."}>
        <TextInput value={form.play_facilities} onChange={(e) => set({ play_facilities: e.target.value })} maxLength={300} disabled={disabled} />
      </Field>
      <Field label="음식" optional hint="판매 메뉴, 이유식·외부 음식 반입 가능 여부. 음식을 팔면 식품접객업 신고증을 함께 받아요.">
        <TextArea value={form.food_info} onChange={(e) => set({ food_info: e.target.value })} maxLength={500} disabled={disabled} />
      </Field>
      <Field label="단체 이용" optional hint="생일파티, 대관 가능 여부와 문의 방법">
        <TextArea value={form.party_info} onChange={(e) => set({ party_info: e.target.value })} maxLength={500} disabled={disabled} />
      </Field>
    </>
  );
}
