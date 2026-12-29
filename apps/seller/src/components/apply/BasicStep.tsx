"use client";

import type { StepProps } from "@/components/apply/form";
import { Field, onlyPhone, SectionTitle, TextArea, TextInput } from "@/components/fields";
import { supabase } from "@/lib/supabase";
import { unwrap, useLoad } from "@/lib/useLoad";

type Neighborhood = { code: string; sigungu: string; dong: string };

const select = "w-full rounded-xl border border-line bg-white px-3.5 py-3 text-base disabled:bg-background";

// 1단계: 상호·소개·동네·주소·전화·예약 링크
export default function BasicStep({ form, set, disabled }: StepProps) {
  const { data: places } = useLoad<Neighborhood[]>(async () => {
    const res = await supabase().from("neighborhoods").select("code, sigungu, dong").order("sigungu").order("dong");
    return unwrap(res);
  });

  const current = places?.find((p) => p.code === form.neighborhood_code);
  const districts = [...new Set((places ?? []).map((p) => p.sigungu))];
  const district = current?.sigungu ?? "";
  const dongs = (places ?? []).filter((p) => p.sigungu === district);

  return (
    <>
      <SectionTitle title="기본 정보" description="부모가 목록과 상세 화면 맨 위에서 보는 내용이에요." />
      <div className="grid gap-x-4 md:grid-cols-2">
        <Field label="상호">
          <TextInput value={form.name} onChange={(e) => set({ name: e.target.value })} minLength={2} maxLength={30} disabled={disabled} />
        </Field>
        <Field label="지점명" optional>
          <TextInput value={form.branch_name} onChange={(e) => set({ branch_name: e.target.value })} maxLength={20} disabled={disabled} />
        </Field>
      </div>
      <Field label="한 줄 소개" hint={`${form.summary.length}/60 · 예: 돌 전 아기도 편하게 노는 영아 전용 공간`}>
        <TextInput value={form.summary} onChange={(e) => set({ summary: e.target.value })} maxLength={60} disabled={disabled} />
      </Field>
      <Field label="상세 소개" optional hint={`${form.description.length}/1500`}>
        <TextArea value={form.description} onChange={(e) => set({ description: e.target.value })} rows={5} maxLength={1500} disabled={disabled} />
      </Field>
      <div className="grid gap-x-4 md:grid-cols-2">
        <Field label="구">
          <select
            className={select}
            value={district}
            disabled={disabled || !places}
            onChange={(e) => {
              const first = places?.find((p) => p.sigungu === e.target.value);
              set({ neighborhood_code: first?.code ?? "" });
            }}>
            <option value="">{places ? "구를 골라 주세요" : "불러오는 중…"}</option>
            {districts.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </Field>
        <Field label="동" hint="부모가 지역으로 찾을 때 쓰여요.">
          <select
            className={select}
            value={form.neighborhood_code}
            disabled={disabled || !district}
            onChange={(e) => set({ neighborhood_code: e.target.value })}>
            {dongs.map((p) => (
              <option key={p.code} value={p.code}>
                {p.dong}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="주소" hint="도로명 주소와 층수까지 적어 주세요. 길찾기에 그대로 쓰여요.">
        <TextInput value={form.address} onChange={(e) => set({ address: e.target.value })} maxLength={200} disabled={disabled} />
      </Field>
      <div className="grid gap-x-4 md:grid-cols-2">
        <Field label="업체 전화번호" hint="부모가 '전화하기'를 누르면 연결돼요.">
          <TextInput
            type="tel"
            inputMode="tel"
            value={form.phone}
            onChange={(e) => set({ phone: onlyPhone(e.target.value) })}
            placeholder="02-000-0000"
            disabled={disabled}
          />
        </Field>
        <Field label="예약 페이지 주소" optional hint="없으면 전화 버튼만 보여요.">
          <TextInput
            type="url"
            inputMode="url"
            value={form.booking_url}
            onChange={(e) => set({ booking_url: e.target.value })}
            placeholder="https://"
            maxLength={500}
            disabled={disabled}
          />
        </Field>
      </div>
    </>
  );
}
