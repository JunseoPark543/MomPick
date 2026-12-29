"use client";

import type { KidsCafeStage } from "@mompick/shared";
import { useState } from "react";

import { Button, Card, ErrorText } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { publishChecks, type CafeRow } from "@/lib/kidsCafe";
import { supabase } from "@/lib/supabase";

import type { Review } from "./KidsCafeReview";

const STAGE_HELP: Record<KidsCafeStage, string> = {
  draft: "업체가 아직 신청서를 제출하지 않았어요. 제출하면 검토할 수 있어요.",
  reviewing: "신청 내용을 읽고 입점을 확정하거나 보완을 요청해 주세요. 확정하면 업체가 서류를 올리고 완성된 페이지를 확인할 수 있어요.",
  rejected: "업체에 보완을 요청했어요. 업체가 고쳐서 다시 제출하면 검토 대기로 돌아와요.",
  approved: "서류를 신청 내용과 대조하고, 안전검사·보험 만료일과 상호 홍보 합의를 적어 주세요. 업체가 완성된 페이지를 확인하면 공개할 수 있어요.",
  published: "부모 화면에 공개 중이에요. 안전검사·보험 만료일이 지나면 저절로 빠져요.",
  expired: "안전검사 또는 보험 만료일이 지나 부모 화면에서 빠졌어요. 새 서류를 받아 확인하고 만료일을 고치면 다시 보여요.",
  hidden: "운영팀이 숨겼어요. 다시 공개하거나, 업체가 고칠 수 있게 수정을 열 수 있어요.",
  suspended: "업체가 정지 상태라 부모 화면에 보이지 않아요.",
};

type Props = { review: Review; row: CafeRow; stage: KidsCafeStage; today: string; onChanged: () => void };

// 진행 상황 · 공개 전 확인 목록 · 입점 확정/보완 요청/공개/숨김
export default function ReviewActions({ review, row, stage, today, onChanged }: Props) {
  const { cafe, priv } = review;
  const savedMessage = priv?.review_message ?? "";
  const [message, setMessage] = useState(savedMessage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const checks = publishChecks(row, today);
  const ready = checks.every((c) => c.done);

  async function run(confirmText: string | null, work: () => Promise<void>, done: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      setNotice(done);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "처리하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  // 업체 신청 현황 화면에 보이는 운영팀 안내
  async function saveMessage() {
    const text = message.trim();
    if (text === savedMessage) return;
    const { error: saveError } = await supabase().from("kids_cafe_private").update({ review_message: text }).eq("cafe_id", cafe.id);
    if (saveError) throw new Error(saveError.message);
    setMessage(text);
  }

  async function setSeller(status: string) {
    if (!cafe.seller) throw new Error("업체 정보를 찾지 못했어요.");
    const { error: updateError } = await supabase().from("sellers").update({ status }).eq("id", cafe.seller.id);
    if (updateError) throw new Error(updateError.message);
  }

  async function setCafe(status: string) {
    const { error: updateError } = await supabase().from("kids_cafes").update({ status }).eq("id", cafe.id);
    if (updateError) throw new Error(updateError.message);
  }

  function requestChanges() {
    if (!message.trim()) return setError("업체에게 보낼 안내(무엇을 고치면 되는지)를 먼저 적어 주세요.");
    run(
      "보완을 요청할까요?\n업체 신청 현황 화면에 적은 안내가 보이고, 업체가 고쳐서 다시 제출해요.",
      async () => {
        await saveMessage();
        await setSeller("rejected");
      },
      "보완을 요청했어요.",
    );
  }

  const reopen = () =>
    run(
      "업체가 신청서를 고칠 수 있게 열까요?\n다시 공개할 때까지 부모 화면에서 내려가요. 업체가 내용을 고치면 완성된 페이지를 다시 확인받아요.",
      async () => {
        await saveMessage();
        await setCafe("submitted");
      },
      "수정을 열었어요. 업체가 고친 뒤 다시 공개해 주세요.",
    );

  const publish = (again: boolean) =>
    run(
      again ? "부모 화면에 다시 공개할까요?" : "부모 화면에 공개할까요?",
      async () => {
        await saveMessage();
        await setCafe("published");
      },
      "공개했어요.",
    );

  const times = [
    ["제출", cafe.submitted_at],
    ["입점 확정·보완 처리", cafe.seller?.reviewed_at ?? null],
    ["업체 페이지 확인", cafe.owner_confirmed_at],
    ["공개", cafe.published_at],
  ].filter((t): t is [string, string] => !!t[1]);

  return (
    <Card>
      <h2 className="text-lg font-bold">진행 상황</h2>
      <p className="mt-1 text-sm leading-6 text-muted">{STAGE_HELP[stage]}</p>

      {stage !== "draft" ? (
        <ul className="mt-4 grid gap-1.5 rounded-xl bg-background px-4 py-3" aria-label="공개 전 확인 목록">
          {checks.map((c) => (
            <li key={c.key} className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className={c.done ? "text-green-600" : "text-muted"} aria-hidden>
                {c.done ? "✓" : "○"}
              </span>
              <span className={c.done ? "" : "font-semibold"}>{c.label}</span>
              <span className="sr-only">{c.done ? "완료" : "아직"}</span>
              {c.detail ? <span className="text-xs text-muted">{c.detail}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}

      {times.length ? (
        <p className="mt-3 text-xs leading-5 text-muted">
          {times.map(([name, at]) => `${name} ${formatDateTime(at)}`).join(" · ")}
        </p>
      ) : null}

      {stage !== "draft" ? (
        <div className="mt-4">
          <label htmlFor="review-message" className="text-sm font-semibold">
            업체에게 보이는 안내
          </label>
          <p className="mt-0.5 text-xs text-muted">
            업체의 신청 현황 화면에 보여요. 보완 요청 때는 꼭 적고, 지난 안내가 남아 있으면 고치거나 지워 주세요. 아래 버튼을 누르면 함께 저장돼요.
          </p>
          <textarea
            id="review-message"
            value={message}
            maxLength={500}
            rows={3}
            onChange={(e) => setMessage(e.target.value)}
            className="mt-2 w-full rounded-lg border border-line px-3 py-2 text-sm"
            placeholder="예: 사진이 어두워요. 놀이 공간이 잘 보이는 사진으로 바꿔 주세요."
          />
        </div>
      ) : null}

      <ErrorText>{error}</ErrorText>
      {notice ? <p className="mb-3 text-sm font-semibold text-green-700">{notice}</p> : null}

      <div className="flex flex-wrap gap-2">
        {stage === "reviewing" ? (
          <Button
            variant="primary"
            size="md"
            disabled={busy}
            onClick={() =>
              run(
                "입점을 확정할까요?\n업체가 서류를 올리고 완성된 페이지를 확인할 수 있게 돼요.",
                async () => {
                  await saveMessage();
                  await setSeller("active");
                },
                "입점을 확정했어요.",
              )
            }>
            입점 확정
          </Button>
        ) : null}
        {stage === "approved" || stage === "hidden" ? (
          <Button variant="primary" size="md" disabled={busy || !ready} onClick={() => publish(stage === "hidden")}>
            {stage === "hidden" ? "다시 공개" : "공개하기"}
          </Button>
        ) : null}
        {stage === "reviewing" || stage === "approved" ? (
          <Button size="md" disabled={busy} onClick={requestChanges}>
            보완 요청
          </Button>
        ) : null}
        {stage === "published" || stage === "expired" ? (
          <Button
            variant="danger"
            size="md"
            disabled={busy}
            onClick={() =>
              run(
                "부모 화면에서 내릴까요?\n신청서와 서류는 그대로 남아요.",
                async () => {
                  await saveMessage();
                  await setCafe("hidden");
                },
                "숨겼어요.",
              )
            }>
            숨기기
          </Button>
        ) : null}
        {stage === "published" || stage === "expired" || stage === "hidden" ? (
          <Button size="md" disabled={busy} onClick={reopen}>
            수정 다시 열기
          </Button>
        ) : null}
        {stage !== "draft" ? (
          <Button
            variant="ghost"
            size="md"
            disabled={busy || message.trim() === savedMessage}
            onClick={() => run(null, saveMessage, "안내를 저장했어요.")}>
            안내만 저장
          </Button>
        ) : null}
      </div>
      {(stage === "approved" || stage === "hidden") && !ready ? (
        <p className="mt-2 text-xs text-muted">위 확인 목록을 모두 채우면 공개할 수 있어요.</p>
      ) : null}
    </Card>
  );
}
