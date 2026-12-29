"use client";

import type { StepProps } from "@/components/apply/form";
import { Field, formatBusinessNumber, SectionTitle, TextArea, TextInput } from "@/components/fields";

// 4단계: 취소·환불 규정과 사업자 정보 (상세 화면 아래에 공개돼요)
export default function RefundStep({ form, set, disabled }: StepProps) {
  return (
    <>
      <SectionTitle
        title="환불·사업자 정보"
        description="예약·결제·환불은 업체가 직접 담당해요. 부모가 미리 알 수 있게 규정을 요약해 주세요."
      />
      <Field label="취소·환불 규정 요약" hint="예: 입장 전 전액 환불, 입장 후 환불 불가. 아래 링크만 있어도 돼요.">
        <TextArea value={form.refund_info} onChange={(e) => set({ refund_info: e.target.value })} rows={4} maxLength={1000} disabled={disabled} />
      </Field>
      <Field label="환불 규정 링크" optional>
        <TextInput
          type="url"
          inputMode="url"
          value={form.refund_url}
          onChange={(e) => set({ refund_url: e.target.value })}
          placeholder="https://"
          maxLength={500}
          disabled={disabled}
        />
      </Field>
      <div className="grid gap-x-4 md:grid-cols-2">
        <Field label="대표자명">
          <TextInput value={form.owner_name} onChange={(e) => set({ owner_name: e.target.value })} maxLength={30} disabled={disabled} />
        </Field>
        <Field label="사업자등록번호">
          <TextInput
            inputMode="numeric"
            value={form.business_number}
            onChange={(e) => set({ business_number: formatBusinessNumber(e.target.value) })}
            placeholder="000-00-00000"
            disabled={disabled}
          />
        </Field>
      </div>
      <p className="rounded-xl bg-background px-4 py-3 text-sm leading-6 text-muted">
        상호·대표자명·사업자등록번호·주소·전화번호는 상세 화면 아래 &lsquo;사업자 정보&rsquo;에 공개돼요. 제출할 때 동의를 한 번 더 받아요.
      </p>
    </>
  );
}
