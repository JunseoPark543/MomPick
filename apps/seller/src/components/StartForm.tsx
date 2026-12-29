"use client";

import { useState, type FormEvent } from "react";

import { Field, onlyPhone, TextInput } from "@/components/fields";
import { Button, ErrorText } from "@/components/ui";
import { friendlyError } from "@/lib/cafe";
import { supabase } from "@/lib/supabase";

// 신청서 시작: 상호·지점명과 담당자 연락처만 먼저 받고, 나머지는 신청서에서 단계별로 채운다
export default function StartForm({ email, onStarted }: { email: string; onStarted: () => void }) {
  const [name, setName] = useState("");
  const [branch, setBranch] = useState("");
  const [manager, setManager] = useState("");
  const [phone, setPhone] = useState("");
  const [managerEmail, setManagerEmail] = useState(email);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error: rpcError } = await supabase().rpc("start_kids_cafe", {
      p_name: name,
      p_branch_name: branch,
      p_manager_name: manager,
      p_manager_phone: phone,
      p_manager_email: managerEmail,
    });
    setLoading(false);
    if (rpcError) return setError(friendlyError(rpcError, "신청서를 만들지 못했어요. 입력한 내용을 확인해 주세요."));
    onStarted();
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-white p-5 md:p-7">
      <h1 className="text-2xl font-bold">입점 신청서 시작하기</h1>
      <p className="mb-6 mt-1.5 text-[15px] text-muted">
        먼저 상호와 담당자 연락처를 적어 주세요. 나머지는 단계별로 나눠 쓰고, 중간에 저장해 두었다가 이어서 쓸 수 있어요.
      </p>
      <ErrorText>{error}</ErrorText>
      <Field label="상호" hint="간판에 적힌 이름이에요. 부모에게 이 이름으로 보여요.">
        <TextInput value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={30} required />
      </Field>
      <Field label="지점명" optional hint="예: 강남점. 지점이 없으면 비워 두세요.">
        <TextInput value={branch} onChange={(e) => setBranch(e.target.value)} maxLength={20} />
      </Field>
      <Field label="담당자 이름">
        <TextInput value={manager} onChange={(e) => setManager(e.target.value)} maxLength={30} required />
      </Field>
      <Field label="담당자 휴대폰">
        <TextInput
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(onlyPhone(e.target.value))}
          placeholder="010-0000-0000"
          minLength={8}
          required
        />
      </Field>
      <Field label="담당자 이메일" hint="담당자 연락처는 맘픽 운영팀만 봐요.">
        <TextInput type="email" value={managerEmail} onChange={(e) => setManagerEmail(e.target.value)} maxLength={100} required />
      </Field>
      <Button variant="primary" size="md" className="min-h-12 w-full text-lg" disabled={loading}>
        {loading ? "만드는 중…" : "신청서 작성 시작"}
      </Button>
    </form>
  );
}
