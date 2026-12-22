"use client";

import { useState } from "react";
import { toQR } from "toqr";
import { Badge, Button, Card, Empty, ErrorText, Loading, PageTitle } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { useLoad, unwrap } from "@/lib/useLoad";

type Guide = { id: string; name: string; district: string; notice: string; offer: string;
  active: boolean; views: number; joins: number; uses: number };
type Summary = { week: string; prior: number; returned: number;
  regions: { district: string; sales: number }[]; guides: Guide[] };

function PartnerQr({ id, name }: Pick<Guide, "id" | "name">) {
  const url = "https://app.mompik.com/welcome?partner=" + id;
  const cells = toQR(url);
  const side = Math.sqrt(cells.length);
  const squares = Array.from(cells, (v,i) => v ? "M"+(i%side)+" "+Math.floor(i/side)+"h1v1h-1z" : "").join("");
  const frame = "-4 -4 " + (side+8) + " " + (side+8);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="'+frame+'" shape-rendering="crispEdges"><rect x="-4" y="-4" width="100%" height="100%" fill="white"/><path d="'+squares+'"/></svg>';
  return <div className="flex flex-wrap items-center gap-3">
    <svg aria-label={name+" 전용 QR"} role="img" width={160} height={160} viewBox={frame} shapeRendering="crispEdges">
      <rect x="-4" y="-4" width={side+8} height={side+8} fill="white"/><path d={squares}/>
    </svg>
    <div className="min-w-0 flex-1">
      <a className="block break-all text-xs text-muted underline" href={url} target="_blank" rel="noreferrer">{url}</a>
      <a className="mt-3 inline-block rounded-lg border border-line px-4 py-2 font-semibold"
         download={name+"-맘픽.svg"} href={"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)}>인쇄용 QR 저장</a>
    </div>
  </div>;
}

export default function PartnersPage() {
  const { data, error, loading, reload } = useLoad(async () => {
    const sb=supabase();
    const [report, places] = await Promise.all([
      sb.rpc("partner_dashboard"), sb.from("neighborhoods").select("sigungu").order("sigungu")
    ]);
    return { summary: unwrap(report) as Summary, districts: Array.from(new Set(unwrap(places).map(p=>p.sigungu))) };
  }, []);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [focus,setFocus]=useState("");
  const summary=data?.summary;
  const input="block w-full rounded-lg border border-line p-3 text-base mt-1 font-normal";

  async function save(form:HTMLFormElement | null, guide?:Guide) {
    if (busy) return;
    if (guide?.active && !window.confirm("이 기관의 안내와 쿠폰 사용을 중지할까요?")) return;
    const values=form && new FormData(form);
    const field=(key:string)=>String(values?.get(key) ?? "").trim();
    setBusy(true);
    setMessage("");
    const result=await supabase().rpc("manage_partner_guide", {
      p_name: field("name"), p_notice: field("notice"), p_district: field("district"),p_offer: field("offer"),
      ...(guide ? {p_id:guide.id,p_active:!guide.active} : {}),
    });
    setBusy(false);
    if (result.error) return setMessage("저장하지 못했어요. 지역과 입력한 내용을 확인해 주세요.");
    form?.reset();
    setFocus(result.data);
    reload();
  }

  return <>
    <PageTitle title="지역 제휴와 QR" description="기관별 안내를 만들고 재방문과 동네 거래를 확인해요." right={<Button onClick={reload}>새로고침</Button>} />
    <ErrorText>{error || message}</ErrorText>
    {loading && !data && <Loading />}
    {summary && <div className="grid gap-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <p className="text-sm text-muted">주간 재방문율 · {summary.week} 시작</p>
          <strong className="mt-2 block text-3xl">{summary.prior ? (summary.returned*100/summary.prior).toFixed(1)+"%" : "집계 대기"}</strong>
          <p className="mt-2 text-sm">지난주 활동 회원 {summary.prior}명 중 이번 주에 다시 온 회원 {summary.returned}명</p>
        </Card>
        <Card>
          <p className="text-sm text-muted">이번 주 구별 직거래 완료</p>
          <strong className="mt-2 block text-3xl">{summary.regions.reduce((n,r)=>n+r.sales,0)}건</strong>
          <p className="mt-2 text-sm">{summary.regions.map(r=>r.district+" "+r.sales+"건").join(" · ") || "완료된 거래가 없어요."}</p>
        </Card>
      </div>
      <Card>
        <h2 className="text-lg font-bold">기관 안내 등록</h2>
        <p className="mb-4 text-sm text-muted">합의한 내용만 입력해 주세요. 공지와 혜택은 QR을 가진 누구나 볼 수 있어요. 개인 정보는 입력하지 마세요.</p>
        <form className="grid gap-3 font-semibold sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void save(e.currentTarget);}}>
          <label>지역<select className={input} name="district" required defaultValue=""><option value="" disabled>구 선택</option>{data.districts.map(d=><option key={d}>{d}</option>)}</select></label>
          <label>기관명<input name="name" required minLength={2} maxLength={60} className={input} /></label>
          <label className="sm:col-span-2">퇴소 후 이용 안내<textarea name="notice" className={input} required minLength={2} maxLength={500} rows={3}/></label>
          <label className="sm:col-span-2">현장 쿠폰 (선택)<input name="offer" maxLength={100} className={input} placeholder="제공 내용과 기간을 적어 주세요. QR당 회원 1회예요."/></label>
          <Button type="submit" variant="primary" size="md" disabled={busy}>안내 등록하고 QR 만들기</Button>
        </form>
      </Card>
      <p className="text-sm text-muted">누적 열람은 중복 방문을 포함해요. 가입은 QR을 거쳐 같은 탭에서 24시간 안에 처음 로그인한 새 회원을 한 번만 세요. 사용은 현장 쿠폰 사용 건수예요.</p>
      {summary.guides.length===0 && <Empty>아직 등록한 기관이 없어요.</Empty>}
      <div className="grid gap-4 lg:grid-cols-2">
        {summary.guides.map(g=><Card key={g.id} className={focus===g.id ? "ring-2 ring-brand" : ""}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="break-all text-lg font-bold">{g.name} · {g.district}</h2>
            <Badge tone={g.active?"green":"gray"}>{g.active?"게시 중":"중지"}</Badge>
          </div>
          <p className="my-2 whitespace-pre-wrap break-words">{g.notice}</p>
          {g.offer && <p className="break-words text-sm">현장 혜택 · {g.offer}</p>}
          {g.active && <PartnerQr {...g}/>}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <strong>열람 {g.views} · 가입 {g.joins} · 사용 {g.uses}</strong>
            <Button disabled={busy} onClick={()=>void save(null,g)}>{g.active?"안내 중지":"다시 게시"}</Button>
          </div>
        </Card>)}
      </div>
    </div>}
  </>;
}
