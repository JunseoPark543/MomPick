import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";

// 입점 신청서 입력 칸. 휴대폰에서도 누르기 쉽게 크게 만든다.

const box =
  "w-full rounded-xl border border-line bg-white px-3.5 py-3 text-base outline-none focus:border-brand disabled:bg-background disabled:text-muted";

export function Field({
  label,
  hint,
  optional,
  children,
}: {
  label: string;
  hint?: ReactNode;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="mb-5 block">
      <span className="mb-1.5 block text-[15px] font-bold">
        {label}
        {optional ? <span className="ml-1.5 text-sm font-normal text-muted">(선택)</span> : null}
      </span>
      {children}
      {hint ? <span className="mt-1.5 block text-sm text-muted">{hint}</span> : null}
    </label>
  );
}

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${box} ${className}`} {...props} />;
}

export function TextArea({ className = "", rows = 3, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={`${box} ${className}`} {...props} />;
}

export function Check({
  checked,
  onChange,
  disabled,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5 has-[:checked]:border-brand has-[:checked]:bg-brand-soft">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        disabled={disabled}
        className="h-5 w-5 shrink-0 accent-[var(--brand)]"
      />
      <span className="text-[15px]">{children}</span>
    </label>
  );
}

export function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-5">
      <h2 className="text-xl font-bold">{title}</h2>
      {description ? <p className="mt-1 text-[15px] text-muted">{description}</p> : null}
    </div>
  );
}

// 전화번호·사업자번호 칸: 숫자와 하이픈만 남긴다
export function onlyPhone(value: string): string {
  return value.replace(/[^0-9-]/g, "").slice(0, 20);
}

// 1234567890 → 123-45-67890
export function formatBusinessNumber(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 10);
  if (digits.length <= 3) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
}
