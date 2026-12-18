"use client";

import { useRef, useState } from "react";
import { Badge, Button, Card, ErrorText } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import type {
  Inbox, ManualRequest, NowResult, PendingItem, PendingList, ResultCode,
} from "../../../../../../supabase/functions/_shared/instagram-reply-now";

const preview = process.env.NODE_ENV === "development";
const labels: Record<ResultCode, string> = {
  sent: "DM 발송 완료", reacted: "하트 완료", skipped: "DM 건너뜀", expired: "24시간 경과",
  queued: "발송 전 중단 · 대기 중", changed: "목록이 바뀌었거나 이미 처리 중이에요.",
  failed: "처리 실패", unknown: "결과 확인 필요 · 인스타그램에서 직접 확인해 주세요.",
  limited: "사용량 제한으로 중단됐어요. 나중에 다시 확인해 주세요.",
  permission: "인스타그램 연결과 권한을 확인해 주세요.", settings: "먼저 DM 답장 설정을 저장하고 AI 연결을 확인해 주세요.",
};

async function request(body: ManualRequest): Promise<PendingList | NowResult> {
  if (preview) {
    if (body.action === "list") {
      const items = body.inbox === "invites" ? [
        { id: "1", username: "sample_family", description: "첫 걸음마 성공한 날이에요 👣", check: "example" },
        { id: "2", username: "sample_family", description: "오늘은 할머니랑 공원 산책", check: "example" },
        { id: "3", username: "sample_daily", description: "엄마를 보고 방긋 웃어요", check: "example" },
      ] : [{ id: "4", username: "sample_daily", description: "최근 24시간 내 받은 예시 대화" }];
      return { items, more: false };
    }
    return { accepted: body.inbox === "invites" ? body.targets.length : 0, outcome: "sent" };
  }
  const { data, error } = await supabase().functions.invoke<PendingList | NowResult>("instagram-dm/reply-now", { body });
  if (error || !data) throw new Error("request_failed");
  return data;
}

// Keep the exact list shown at confirmation. A new invitation must wait for a refresh.
function groupItems(items: PendingItem[], inbox: Inbox) {
  const groups = new Map<string, PendingItem[]>();
  for (const item of items) {
    const key = inbox === "invites" ? item.username.toLowerCase() : item.id;
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  return [...groups.values()];
}

export default function ReplyNow({ onComplete }: { onComplete?: () => void }) {
  const [inbox, setInbox] = useState<Inbox>("invites");
  const [list, setList] = useState<PendingList | null>(null);
  const [selection, setSelection] = useState<string[]>([]);
  const [progress, setProgress] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const invites = inbox === "invites";
  const eligible = (list?.items ?? []).filter((item) => !invites || (!!item.username && !!item.check));
  const selected = eligible.filter((item) => selection.includes(item.id));
  const busy = !!progress;

  async function load(target: Inbox) {
    if (lock.current) return;
    lock.current = true;
    setInbox(target);
    setList(null);
    setSelection([]);
    setResults([]);
    setError("");
    setProgress("목록을 불러오는 중…");
    try {
      const data = await request({ action: "list", inbox: target });
      if ("outcome" in data) setError(labels[data.outcome]);
      else if (Array.isArray(data.items)) setList(data);
      else throw new Error();
    } catch {
      setError("목록을 불러오지 못했어요. 관리자 로그인과 인스타그램 연결을 확인해 주세요.");
    } finally {
      setProgress("");
      lock.current = false;
    }
  }

  async function run(all: boolean) {
    const items = all ? eligible : selected;
    if (lock.current || !items.length) return;
    const groups = groupItems(items, inbox);
    const scope = all ? "목록 전체" : "선택한 항목";
    const names = groups.map(([item]) => item.username ? "@" + item.username : item.description).slice(0, 5).join(", ");
    const confirmation = invites
      ? `초대 ${items.length}건을 수락하면 @mompik_2026 프로필에 실제로 공개됩니다. ${groups.length}개 계정에 첫 DM을 최대 한 번씩 보냅니다.`
      : `${groups.length}개 대화에 지금 답장합니다. 공동게시물 후속 대화에 질문이 없으면 하트만 남깁니다.`;
    if (!window.confirm(`${preview ? "[예시 · 실제 전송 없음] " : ""}${scope}\n${names}${groups.length > 5 ? " 외 " + (groups.length - 5) + "개 계정" : ""}\n\n${confirmation}\n자동화 스위치는 그대로 유지됩니다. 진행할까요?`)) return;

    lock.current = true;
    setError("");
    setResults([]);
    let done = 0;
    try {
      for (const group of groups) {
        const first = group[0];
        const who = first.username ? "@" + first.username : first.description;
        setProgress(`${done + 1}/${groups.length} · ${who} 처리 중…`);
        const data = await request(invites
          ? { action: "run", inbox: "invites", targets: group.map(({ id, check }) => ({ id, check: check! })) }
          : { action: "run", inbox: "messages", messageId: first.id });
        if (!("outcome" in data) || !Object.hasOwn(labels, data.outcome)) throw new Error();
        const state = invites ? `수락 ${data.accepted}/${group.length}건 · ` : "";
        setResults((prev) => [...prev, who + " · " + state + labels[data.outcome]]);
        done++;
        if (["settings", "permission", "limited", "unknown"].includes(data.outcome)) break;
      }
      if (done < groups.length) setError(`나머지 ${groups.length - done}개 계정은 처리하지 않았어요. 목록을 다시 확인해 주세요.`);
    } catch {
      const item = groups[done][0];
      setError(`${item.username ? "@" + item.username : item.description} 처리 결과를 확인할 수 없어 멈췄어요. 다시 시도하기 전에 인스타그램에서 확인해 주세요.`);
    } finally {
      setList(null);
      setSelection([]);
      setProgress("");
      lock.current = false;
      onComplete?.();
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">지금 답장</h2>
        <Badge tone="brand">{preview ? "예시 · 실제 전송 없음" : "한 번만 실행"}</Badge>
      </div>
      <p className="break-keep text-sm leading-relaxed">자동화가 꺼져 있어도 저장한 말투로 바로 처리해요. 예약 시간과 스위치는 바뀌지 않아요.</p>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-background p-1">
        {(["invites", "messages"] as const).map((mode) => (
          <button type="button" key={mode} disabled={busy} aria-pressed={inbox === mode}
            className={`rounded-lg px-1 py-2.5 text-[13px] font-semibold sm:text-sm ${inbox === mode ? "bg-white shadow-sm" : "text-muted"}`}
            onClick={() => void load(mode)}>{mode === "invites" ? "공동게시물 초대" : "대기 DM"}</button>
        ))}
      </div>
      <p className="break-keep text-sm leading-relaxed">
        {invites
          ? "수락하면 맘픽 프로필에 공개돼요. 같은 계정은 선택한 게시물 중 최신 글의 본문으로 한 번만 답장해요. 본문이나 최근 24시간 내 수신 기록이 없으면 수락만 해요."
          : "24시간 안에 온 텍스트를 대화별로 모아 답장해요. 이미 직접 답한 대화는 건너뛰고, 공동게시물 후속 대화에 질문이 없으면 하트만 남겨요."}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {list && <span className="text-sm font-semibold">전체 {list.items.length}건 · 선택 {selected.length}건</span>}
        <Button type="button" disabled={busy} onClick={() => void load(inbox)} className="min-h-10">
          {list ? "새로고침" : invites ? "초대 목록 불러오기" : "대기 DM 불러오기"}
        </Button>
      </div>
      {list?.more ? <p className="text-sm">목록 일부만 불러왔어요. 전체 처리는 현재 보이는 항목에만 적용돼요.</p> : null}
      {list && !list.items.length && <p className="text-sm text-muted">지금 처리할 {invites ? "초대가" : "대화가"} 없어요.</p>}
      {list && list.items.length > 0 && <>
        <ul className="max-h-96 divide-y divide-line overflow-y-auto rounded-xl border border-line">
          {list.items.map((item) => {
            const disabled = invites && (!item.username || !item.check);
            return <li key={item.id}>
              <label className="flex cursor-pointer items-start gap-3 p-3 text-sm has-checked:bg-brand-soft">
                <input className="mt-0.5 size-5 shrink-0 accent-brand" type="checkbox" disabled={busy || disabled}
                  checked={selection.includes(item.id)}
                  onChange={() => setSelection((ids) => ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [...ids, item.id])} />
                <span className="min-w-0 break-words">
                  <strong className="block break-all">{item.username ? "@" + item.username : disabled ? "계정 확인 필요 · 처리 제외" : "인스타그램 대화"}</strong>
                  <span className="mt-1 block whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{item.description}</span>
                  {invites && <span className="mt-1 block break-all text-xs text-muted">게시물 {item.id}</span>}
                </span>
              </label>
            </li>;
          })}
        </ul>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="primary" size="md" disabled={busy || !selected.length}
            onClick={() => void run(false)} className="flex-1 whitespace-nowrap">선택 처리 {selected.length}건</Button>
          <Button type="button" size="md" disabled={busy || !eligible.length}
            onClick={() => void run(true)} className="flex-1 whitespace-nowrap">전체 처리 {eligible.length}건</Button>
        </div>
      </>}
      {progress && <p role="status" className="break-all text-sm font-semibold">{progress}</p>}
      {progress && list && <p className="text-sm text-muted">처리가 끝날 때까지 이 화면을 열어 두세요.</p>}
      {results.length > 0 && <div role="status" className="space-y-1 rounded-xl bg-background p-3 text-sm">
        <p className="font-semibold">{preview ? "예시 결과" : "처리 결과"}</p>
        {results.map((result, i) => <p key={i} className="break-words [overflow-wrap:anywhere]">{result}</p>)}
      </div>}
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
