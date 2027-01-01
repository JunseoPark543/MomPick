"use client";

import { useState } from "react";

import { PARTNER_EMAIL } from "@/lib/links";

const TYPES = [
  { value: "food", label: "이유식·유아 식품" },
  { value: "kids", label: "키즈카페·놀이공간" },
  { value: "goods", label: "유아용품·완구·의류" },
  { value: "etc", label: "사진관·체험·기타" },
] as const;

type TypeKey = (typeof TYPES)[number]["value"];

const COMMON_DOCS = ["사업자등록증 사본", "통신판매업 신고증 (온라인 직접 판매 시, 면제면 사유)"];

const DOCS: Record<TypeKey, string[]> = {
  food: [
    "영업신고증 또는 영업등록증",
    "품목제조보고서 (식품제조·가공업)",
    "HACCP 인증서 (의무 대상)",
    "자가품질검사 성적서 (대상)",
    "원재료·알레르기·소비기한 표시 사진",
    "생산물배상책임보험 (권장)",
  ],
  kids: [
    "놀이시설 설치검사·정기검사 합격증",
    "어린이놀이시설 배상책임보험",
    "안전교육 이수증",
    "기타유원시설업 신고증 (해당 시)",
    "휴게음식점 등 영업신고증 (음식 판매 시)",
    "화재배상책임보험 (해당 시)",
  ],
  goods: ["KC 인증·확인 번호 또는 공급자적합성확인서", "시험성적서", "수입 신고·정품 유통 증빙 (수입품)"],
  etc: ["업종에 필요한 신고·등록증", "배상책임보험 증권", "아동 사진 처리 방침 (촬영 시)"],
};

const TEXT_FIELDS = [
  { key: "name", label: "상호", hint: "", type: "text", inputMode: undefined },
  { key: "ceo", label: "대표자명", hint: "", type: "text", inputMode: undefined },
  { key: "bizno", label: "사업자등록번호", hint: "(숫자 10자리)", type: "text", inputMode: "numeric" },
  { key: "addr", label: "사업장 주소", hint: "", type: "text", inputMode: undefined },
  { key: "cs", label: "고객 문의 전화", hint: "", type: "tel", inputMode: undefined },
  { key: "person", label: "담당자 이름", hint: "", type: "text", inputMode: undefined },
  { key: "phone", label: "담당자 연락처", hint: "", type: "tel", inputMode: undefined },
  { key: "email", label: "담당자 이메일", hint: "", type: "email", inputMode: undefined },
] as const;

type TextKey = (typeof TEXT_FIELDS)[number]["key"] | "items" | "link" | "refund";

const LONG_LABEL = {
  items: "주요 상품·서비스와 가게 소개",
  refund: "환불·교환 안내",
} as const;

const fieldClass =
  "mt-2 w-full rounded-2xl border border-line bg-white px-4 py-3 text-[16px] text-foreground outline-none transition-colors focus:border-brand focus:ring-2 focus:ring-brand/20";
const labelClass = "mt-6 block text-[15px] font-bold";
const checkClass = "flex items-start gap-3 py-2 text-[15px] leading-[1.6]";
const linkClass = "font-semibold text-brand underline underline-offset-4";

const EMPTY_VALUES: Record<TextKey, string> = {
  name: "", ceo: "", bizno: "", addr: "", cs: "", person: "", phone: "", email: "", items: "", link: "", refund: "",
};

export default function ApplyForm() {
  const [type, setType] = useState<TypeKey | "">("");
  const [values, setValues] = useState<Record<TextKey, string>>(EMPTY_VALUES);
  const [docs, setDocs] = useState<Record<string, boolean>>({});
  const [agree, setAgree] = useState({ a1: false, a2: false, a3: false, m: false, p1: false, p2: false, p3: false });
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [copied, setCopied] = useState("");

  const docList = type ? [...COMMON_DOCS, ...DOCS[type]] : [];

  const setValue = (key: TextKey, v: string) => {
    setValues((prev) => ({ ...prev, [key]: v }));
    setResult("");
  };
  const toggleAgree = (key: keyof typeof agree) => {
    setAgree((prev) => ({ ...prev, [key]: !prev[key] }));
    setResult("");
  };
  const openDetails = (id: string) => {
    const el = document.getElementById(id);
    if (el instanceof HTMLDetailsElement) el.open = true;
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const required: [string, string][] = [
      ["업종", type],
      ...TEXT_FIELDS.map((f): [string, string] => [f.label, values[f.key]]),
      [LONG_LABEL.items, values.items],
      [LONG_LABEL.refund, values.refund],
    ];
    const missing = required.filter(([, v]) => !v.trim()).map(([l]) => l);
    let message = "";
    if (missing.length) message = `입력해 주세요: ${missing.join(", ")}`;
    else if (values.bizno.replace(/\D/g, "").length !== 10) message = "사업자등록번호는 숫자 10자리예요.";
    else if (!/^\S+@\S+\.\S+$/.test(values.email.trim())) message = "이메일 주소를 확인해 주세요.";
    else if (!(agree.a1 && agree.a2 && agree.a3)) message = "필수 동의 3개에 체크해 주세요.";
    setError(message);
    setCopied("");
    if (message) {
      setResult("");
      return;
    }
    const yn = (v: boolean) => (v ? "동의" : "미동의");
    const list = (checked: boolean) =>
      docList.filter((d) => !!docs[d] === checked).map((d) => `- ${d}`).join("\n") || "- 없음";
    const typeLabel = TYPES.find((t) => t.value === type)?.label ?? "";
    const lines = [
      "[맘픽 입점 신청서]",
      `업종: ${typeLabel}`,
      ...TEXT_FIELDS.map((f) => `${f.label}: ${values[f.key].trim()}`),
      `${LONG_LABEL.items}: ${values.items.trim()}`,
      `홈페이지·SNS·주문 링크: ${values.link.trim()}`,
      `${LONG_LABEL.refund}: ${values.refund.trim()}`,
      "",
      "[첨부할 서류]",
      list(true),
      "",
      "[체크하지 않은 서류]",
      list(false),
      "",
      "입점 약관: 동의",
      "개인정보 필수: 동의",
      "사실 확인: 확인",
      `안내 수신(선택): ${yn(agree.m)}`,
      `홍보-웹사이트: ${yn(agree.p1)}`,
      `홍보-인스타그램: ${yn(agree.p2)}`,
      `홍보-유튜브: ${yn(agree.p3)}`,
      `작성일: ${new Date().toLocaleDateString("ko-KR")}`,
    ];
    setResult(lines.join("\n"));
    requestAnimationFrame(() => document.getElementById("apply-result")?.scrollIntoView({ behavior: "smooth" }));
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(result);
      setCopied("복사했어요. 메일 본문에 붙여 넣어 주세요.");
    } catch {
      (document.getElementById("apply-result-text") as HTMLTextAreaElement | null)?.select();
      setCopied("자동 복사가 안 돼요. 선택된 글을 직접 복사해 주세요.");
    }
  }

  const mailHref = `mailto:${PARTNER_EMAIL}?subject=${encodeURIComponent(`[입점 신청] ${values.name.trim()}`)}&body=${encodeURIComponent(result)}`;

  return (
    <form onSubmit={submit} noValidate className="rounded-[28px] bg-soft px-6 py-8 md:p-12">
      <p className="text-sm text-muted">* 표시는 필수예요.</p>

      <label htmlFor="apply-type" className={labelClass}>업종 *</label>
      <select
        id="apply-type"
        value={type}
        onChange={(e) => {
          setType(e.target.value as TypeKey | "");
          setDocs({});
          setResult("");
        }}
        className={fieldClass}
      >
        <option value="">선택해 주세요</option>
        {TYPES.map((t) => (
          <option key={t.value} value={t.value}>{t.label}</option>
        ))}
      </select>

      <fieldset className="mt-6 rounded-2xl bg-white px-5 py-4">
        <legend className="px-1 text-[15px] font-bold">준비한 서류 (첨부할 것에 체크)</legend>
        {docList.length ? (
          docList.map((d) => (
            <label key={d} className={checkClass}>
              <input
                type="checkbox"
                checked={!!docs[d]}
                onChange={() => {
                  setDocs((prev) => ({ ...prev, [d]: !prev[d] }));
                  setResult("");
                }}
                className="mt-1 size-4 accent-brand"
              />
              <span>{d}</span>
            </label>
          ))
        ) : (
          <p className="py-2 text-sm text-muted">업종을 고르면 목록이 나와요.</p>
        )}
      </fieldset>

      {TEXT_FIELDS.map((f) => (
        <div key={f.key}>
          <label htmlFor={`apply-${f.key}`} className={labelClass}>
            {f.label} *{f.hint ? <span className="ml-1 text-sm font-normal text-muted">{f.hint}</span> : null}
          </label>
          <input
            id={`apply-${f.key}`}
            type={f.type}
            inputMode={f.inputMode}
            value={values[f.key]}
            onChange={(e) => setValue(f.key, e.target.value)}
            className={fieldClass}
          />
        </div>
      ))}

      <label htmlFor="apply-items" className={labelClass}>{LONG_LABEL.items} *</label>
      <textarea id="apply-items" rows={5} value={values.items} onChange={(e) => setValue("items", e.target.value)} className={fieldClass} />

      <label htmlFor="apply-link" className={labelClass}>홈페이지·SNS·주문 링크</label>
      <input id="apply-link" type="text" value={values.link} onChange={(e) => setValue("link", e.target.value)} className={fieldClass} />

      <label htmlFor="apply-refund" className={labelClass}>{LONG_LABEL.refund} *</label>
      <textarea id="apply-refund" rows={4} value={values.refund} onChange={(e) => setValue("refund", e.target.value)} className={fieldClass} />

      <fieldset className="mt-8 rounded-2xl bg-white px-5 py-4">
        <legend className="px-1 text-[15px] font-bold">동의</legend>
        <label className={checkClass}>
          <input type="checkbox" checked={agree.a1} onChange={() => toggleAgree("a1")} className="mt-1 size-4 accent-brand" />
          <span>[필수] <a href="#terms" onClick={() => openDetails("terms")} className={linkClass}>입점 약관</a>을 읽고 동의해요.</span>
        </label>
        <label className={checkClass}>
          <input type="checkbox" checked={agree.a2} onChange={() => toggleAgree("a2")} className="mt-1 size-4 accent-brand" />
          <span>[필수] <a href="#privacy" onClick={() => openDetails("privacy")} className={linkClass}>개인정보 수집·이용</a>에 동의해요.</span>
        </label>
        <label className={checkClass}>
          <input type="checkbox" checked={agree.a3} onChange={() => toggleAgree("a3")} className="mt-1 size-4 accent-brand" />
          <span>[필수] 제출하는 정보와 서류가 사실임을 확인해요.</span>
        </label>
        <label className={checkClass}>
          <input type="checkbox" checked={agree.m} onChange={() => toggleAgree("m")} className="mt-1 size-4 accent-brand" />
          <span>[선택] 이벤트·새 서비스 안내 받기</span>
        </label>
        <label className={checkClass}>
          <input type="checkbox" checked={agree.p1} onChange={() => toggleAgree("p1")} className="mt-1 size-4 accent-brand" />
          <span>[선택] <a href="#promo" onClick={() => openDetails("promo")} className={linkClass}>홍보 사용</a>: 맘픽 웹사이트</span>
        </label>
        <label className={checkClass}>
          <input type="checkbox" checked={agree.p2} onChange={() => toggleAgree("p2")} className="mt-1 size-4 accent-brand" />
          <span>[선택] 홍보 사용: 인스타그램</span>
        </label>
        <label className={checkClass}>
          <input type="checkbox" checked={agree.p3} onChange={() => toggleAgree("p3")} className="mt-1 size-4 accent-brand" />
          <span>[선택] 홍보 사용: 유튜브</span>
        </label>
      </fieldset>

      <button
        type="submit"
        className="mt-8 inline-flex min-h-13 items-center justify-center rounded-full border border-brand/35 bg-brand/10 px-8 text-[17px] font-bold text-foreground transition-colors hover:bg-brand/20 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
      >
        신청서 만들기
      </button>
      <p id="apply-error" role="alert" className="mt-3 text-[15px] font-semibold text-brand">{error}</p>

      {result ? (
        <div id="apply-result" className="mt-6 rounded-2xl bg-white p-5">
          <p className="text-[15px] leading-[1.7]">
            <b>아직 접수되지 않았어요.</b> 아래 내용을 복사해 <b>{PARTNER_EMAIL}</b> 로 서류와 함께 보내 주세요.
          </p>
          <textarea id="apply-result-text" readOnly value={result} rows={14} className={`${fieldClass} font-mono text-[14px]`} />
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button type="button" onClick={copy} className="rounded-full bg-brand px-6 py-3 text-[16px] font-bold text-white hover:bg-brand/85">
              신청서 복사
            </button>
            <a href={mailHref} className={`text-[16px] ${linkClass}`}>메일 앱 열기</a>
            <span className="text-sm text-muted">{copied}</span>
          </div>
        </div>
      ) : null}

      <p className="mt-6 text-sm text-muted">이 페이지는 입력한 내용을 서버에 저장하거나 전송하지 않아요.</p>
    </form>
  );
}
