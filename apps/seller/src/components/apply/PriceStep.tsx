"use client";

import { WEEK_DAYS, type DayKey } from "@mompick/shared";

import type { StepProps } from "@/components/apply/form";
import { Field, SectionTitle, TextInput } from "@/components/fields";
import { Button } from "@/components/ui";

const DEFAULT_DAY = { open: "10:00", close: "20:00" };

// 2단계: 요금과 요일별 영업시간
export default function PriceStep({ form, set, disabled }: StepProps) {
  const hours = form.hours;

  function setDay(key: DayKey, value: { open: string; close: string } | null) {
    set({ hours: { ...hours, days: { ...hours.days, [key]: value } } });
  }

  // 월요일(없으면 처음 연 요일) 시간을 모든 요일에 똑같이 넣는다
  function copyToAll() {
    const base = WEEK_DAYS.map(({ key }) => hours.days[key]).find(Boolean) ?? DEFAULT_DAY;
    const days = { ...hours.days };
    for (const { key } of WEEK_DAYS) if (days[key]) days[key] = { ...base };
    set({ hours: { ...hours, days } });
  }

  return (
    <>
      <SectionTitle title="요금·영업시간" description="부모가 가장 먼저 확인하는 정보예요. 바뀌면 운영팀에 알려 주세요." />
      <div className="grid gap-x-4 md:grid-cols-3">
        <Field label="아이 기본 요금 (원)">
          <TextInput inputMode="numeric" value={form.child_price} onChange={(e) => set({ child_price: e.target.value.replace(/[^0-9]/g, "") })} placeholder="15000" disabled={disabled} />
        </Field>
        <Field label="보호자 요금 (원)" optional hint="무료면 0">
          <TextInput inputMode="numeric" value={form.guardian_price} onChange={(e) => set({ guardian_price: e.target.value.replace(/[^0-9]/g, "") })} placeholder="0" disabled={disabled} />
        </Field>
        <Field label="기본 이용 시간 (분)">
          <TextInput inputMode="numeric" value={form.base_minutes} onChange={(e) => set({ base_minutes: e.target.value.replace(/[^0-9]/g, "") })} placeholder="120" disabled={disabled} />
        </Field>
      </div>
      <Field label="추가 요금" optional hint="예: 30분마다 3,000원">
        <TextInput value={form.price_extra} onChange={(e) => set({ price_extra: e.target.value })} maxLength={100} disabled={disabled} />
      </Field>
      <Field label="요금 참고" optional hint="예: 주말·공휴일 2,000원 추가, 24개월 미만 50% 할인">
        <TextInput value={form.price_note} onChange={(e) => set({ price_note: e.target.value })} maxLength={200} disabled={disabled} />
      </Field>

      <div className="mb-3 mt-2 flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold">요일별 영업시간</h3>
        <Button type="button" onClick={copyToAll} disabled={disabled}>
          첫 영업일 시간을 모두 적용
        </Button>
      </div>
      <div className="mb-5 divide-y divide-line rounded-xl border border-line bg-white">
        {WEEK_DAYS.map(({ key, label }) => {
          const day = hours.days[key];
          return (
            <div key={key} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-2.5">
              <span className="w-6 font-bold">{label}</span>
              <label className="flex min-h-11 items-center gap-2 text-[15px]">
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[var(--brand)]"
                  checked={!day}
                  disabled={disabled}
                  onChange={(e) => setDay(key, e.target.checked ? null : { ...DEFAULT_DAY })}
                />
                휴무
              </label>
              {day ? (
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={day.open}
                    disabled={disabled}
                    onChange={(e) => setDay(key, { ...day, open: e.target.value })}
                    className="rounded-lg border border-line px-2 py-2 text-base"
                    aria-label={`${label}요일 여는 시간`}
                  />
                  <span>~</span>
                  <input
                    type="time"
                    value={day.close}
                    disabled={disabled}
                    onChange={(e) => setDay(key, { ...day, close: e.target.value })}
                    className="rounded-lg border border-line px-2 py-2 text-base"
                    aria-label={`${label}요일 닫는 시간`}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="grid gap-x-4 md:grid-cols-2">
        <Field label="입장 마감" optional hint="예: 마감 1시간 전">
          <TextInput value={hours.lastEntry} onChange={(e) => set({ hours: { ...hours, lastEntry: e.target.value } })} maxLength={60} disabled={disabled} />
        </Field>
        <Field label="휴무일 안내" optional hint="예: 설·추석 당일 휴무">
          <TextInput value={hours.closedNote} onChange={(e) => set({ hours: { ...hours, closedNote: e.target.value } })} maxLength={100} disabled={disabled} />
        </Field>
      </div>
    </>
  );
}
