"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { Button, ErrorText } from "@/components/ui";
import { supabase } from "@/lib/supabase";

export default function AdminSecondFactor({ signOut }: { signOut: () => Promise<void> }) {
  const [factors, setFactors] = useState<{id: string; label: string}[] | null>(null);
  const [factorId, setFactorId] = useState("");
  const [qr, setQr] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    supabase().auth.mfa.listFactors().then(({data, error}) => {
      if (!active) return;
      if (error) return setError("등록 정보를 확인하지 못했어요. 다시 로그인해 주세요.");
      const list = data.totp.filter(f => f.status === "verified")
        .map((f, i) => ({id:f.id, label:f.friendly_name || "기기 " + (i+1)}));
      setFactors(list);
      setFactorId(list[0]?.id ?? "");
    });
    return () => { active = false; };
  }, []);

  async function enroll() {
    if (busy || !factors || factors.length || factorId) return;
    setBusy(true);
    setError("");
    const mfa = supabase().auth.mfa;
    try {
      const { data } = await mfa.listFactors();
      if (!data || data.totp.some(f => f.status === "verified")) throw Error();
      for (const f of data.all) {
        if (f.status === "unverified" && f.factor_type === "totp" && f.friendly_name === "맘픽 관리자") {
          const result = await mfa.unenroll({factorId:f.id});
          if (result.error) throw result.error;
        }
      }
      const result = await mfa.enroll({factorType:"totp", friendlyName:"맘픽 관리자", issuer:"MomPick"});
      if (result.error) throw result.error;
      setFactorId(result.data.id);
      setQr(result.data.totp.qr_code);
    } catch {
      setError("등록을 시작할 수 없어요. 관리자 2단계 로그인 설정을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    if (busy || !factorId || code.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      const {error} = await supabase().auth.mfa.challengeAndVerify({factorId, code});
      if (error) throw error;
      setQr("");
      window.location.reload();
    } catch {
      setCode("");
      setError("코드가 맞지 않거나 만료됐어요. 새 코드를 확인해 주세요.");
      setBusy(false);
    }
  }

  return <main className="mx-auto mt-16 w-full max-w-sm p-5">
    <h1 className="mb-3 text-2xl font-bold">관리자 2단계 로그인</h1>
    <div className="grid gap-4 rounded-2xl border border-line bg-white p-5">
      {factors?.length === 0 && !qr && <>
        <p>처음 한 번만 휴대폰의 일회용 코드 앱을 연결해 주세요.</p>
        <Button onClick={enroll} disabled={busy}>연결용 QR 만들기</Button>
      </>}
      {qr && <>
        <p>코드 앱에서 QR을 스캔해 주세요. QR을 저장하거나 공유하지 마세요.</p>
        <Image unoptimized className="mx-auto" alt="코드 앱 연결용 QR" src={qr} width={192} height={192} />
      </>}
      {factors && factors.length > 1 && <select aria-label="코드 기기" value={factorId} onChange={e=>setFactorId(e.target.value)}>
        {factors.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}
      </select>}
      {factorId && <form className="grid gap-3" onSubmit={e=>{e.preventDefault(); void verify();}}>
        <label htmlFor="admin-code">코드 앱의 숫자 6자리</label>
        <input id="admin-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
          onChange={e=>setCode(e.target.value.replace(/\D/g,""))} className="rounded-lg border p-3 text-xl tracking-widest" />
        <Button type="submit" variant="primary" disabled={busy || code.length !== 6}>확인하고 시작하기</Button>
      </form>}
      <ErrorText>{error}</ErrorText>
      <Button variant="ghost" onClick={signOut}>로그아웃</Button>
    </div>
  </main>;
}
