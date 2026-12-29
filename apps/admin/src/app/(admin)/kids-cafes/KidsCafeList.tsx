"use client";

import { KIDS_CAFE_STAGE_LABELS, seoulToday, type KidsCafeStage } from "@mompick/shared";
import Link from "next/link";
import { useState } from "react";

import { Badge, Button, Empty, ErrorText, Loading, PageTitle, Table, Td } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { CAFE_ROW_COLUMNS, cafeStage, cafeTodo, STAGE_TONE, type CafeRow, type Todo } from "@/lib/kidsCafe";
import { supabase } from "@/lib/supabase";
import { unwrap, useLoad } from "@/lib/useLoad";

type Item = { row: CafeRow; stage: KidsCafeStage; todo: Todo };

const FILTERS: { key: string; label: string; match: (item: Item) => boolean }[] = [
  { key: "todo", label: "할 일", match: (i) => i.todo.level === "action" || i.todo.level === "warn" },
  { key: "progress", label: "검토·공개 준비", match: (i) => ["reviewing", "rejected", "approved"].includes(i.stage) },
  { key: "published", label: "공개 중", match: (i) => i.stage === "published" },
  { key: "closed", label: "숨김·만료", match: (i) => ["hidden", "expired", "suspended"].includes(i.stage) },
  { key: "draft", label: "작성 중", match: (i) => i.stage === "draft" },
  { key: "all", label: "전체", match: () => true },
];

const LEVEL_ORDER: Record<Todo["level"], number> = { action: 0, warn: 1, wait: 2, none: 3 };
const LEVEL_CLASS: Record<Todo["level"], string> = {
  action: "font-semibold text-brand",
  warn: "font-semibold text-amber-700",
  wait: "text-muted",
  none: "text-muted",
};

// 키즈카페 입점 목록: 운영팀이 지금 할 일을 먼저 보여 준다
export default function KidsCafeList() {
  const [filter, setFilter] = useState("todo");
  const today = seoulToday();
  const { data, error, loading } = useLoad<CafeRow[]>(async () => {
    const res = await supabase().from("kids_cafes").select(CAFE_ROW_COLUMNS).order("created_at", { ascending: false }).returns<CafeRow[]>();
    return unwrap(res);
  });

  const items: Item[] = (data ?? []).map((row) => ({ row, stage: cafeStage(row, today), todo: cafeTodo(row, today) }));
  const active = FILTERS.find((f) => f.key === filter) ?? FILTERS[0];
  const shown = items.filter(active.match).sort((a, b) => LEVEL_ORDER[a.todo.level] - LEVEL_ORDER[b.todo.level]);

  return (
    <>
      <PageTitle
        title="키즈카페 입점"
        description="신청을 검토하고, 서류를 대조하고, 공개·숨김과 안전검사·보험 만료일을 관리해요. 만료일이 지나면 부모 화면에서 저절로 빠져요."
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button key={f.key} variant={filter === f.key ? "primary" : "secondary"} onClick={() => setFilter(f.key)}>
            {f.label} {data ? items.filter(f.match).length : ""}
          </Button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      {loading && !data ? <Loading /> : null}
      {data && shown.length === 0 ? <Empty>{filter === "todo" ? "지금 처리할 일이 없어요." : "해당하는 키즈카페가 없어요."}</Empty> : null}
      {shown.length > 0 ? (
        <Table head={["업체", "단계", "다음 할 일", "안전검사 · 보험 만료", "정보 확인", "신청"]}>
          {shown.map(({ row, stage, todo }) => (
            <tr key={row.id}>
              <Td>
                <Link href={`/kids-cafes?id=${row.id}`} className="font-semibold underline-offset-2 hover:underline">
                  {row.name} {row.branch_name}
                </Link>
                {row.neighborhood ? (
                  <p className="mt-1 text-xs text-muted">
                    {row.neighborhood.sigungu} {row.neighborhood.dong}
                  </p>
                ) : null}
              </Td>
              <Td>
                <Badge tone={STAGE_TONE[stage]}>{KIDS_CAFE_STAGE_LABELS[stage]}</Badge>
              </Td>
              <Td className={`max-w-xs ${LEVEL_CLASS[todo.level]}`}>{todo.text}</Td>
              <Td className="whitespace-nowrap text-xs">
                <p>검사 {row.inspection_status === "not_applicable" ? "해당 없음" : row.inspection_expires_at ?? "-"}</p>
                <p>보험 {row.insurance_expires_at ?? "-"}</p>
              </Td>
              <Td className="whitespace-nowrap text-xs">{row.verified_at ?? "-"}</Td>
              <Td className="whitespace-nowrap text-xs text-muted">{row.submitted_at ? formatDateTime(row.submitted_at) : "제출 전"}</Td>
            </tr>
          ))}
        </Table>
      ) : null}
    </>
  );
}
