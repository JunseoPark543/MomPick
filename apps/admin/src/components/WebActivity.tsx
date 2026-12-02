"use client";

import { Card, ErrorText, Loading } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { unwrap, useLoad } from "@/lib/useLoad";

const METRICS = [
  { kind: "buyer_login", label: "로그인 횟수" },
  { kind: "buyer_visit", label: "구매자 웹 방문" },
  { kind: "partner_visit", label: "입점 안내 방문" },
];

export default function WebActivity() {
  const { data, loading, error } = useLoad(async () => unwrap(await supabase().rpc("web_activity_summary")));
  const totals = new Map(data?.map((row) => [row.kind, row]));

  return (
    <section className="mt-8" aria-labelledby="web-activity-title">
      <h2 id="web-activity-title" className="text-xl font-bold">방문 통계</h2>
      <p className="mt-1 mb-4 text-sm text-muted">한국 시간 기준이에요. 방문은 각 브라우저에서 하루 한 번 세어요.</p>
      <ErrorText>{error ? "방문 통계를 불러오지 못했어요." : ""}</ErrorText>
      {loading && !data ? <Loading /> : null}
      {data && data.length > 0 ? (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-72 text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th scope="col" className="pb-3 text-left">항목</th>
                <th scope="col" className="px-2 pb-3 text-right">오늘</th>
                <th scope="col" className="px-2 pb-3 text-right">최근 7일</th>
                <th scope="col" className="pl-2 pb-3 text-right">최근 30일</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {METRICS.map(({ kind, label }) => {
                const row = totals.get(kind);
                return (
                  <tr key={kind}>
                    <th scope="row" className="py-3 text-left font-semibold">{label}</th>
                    <td className="px-2 text-right tabular-nums">{(row?.today ?? 0).toLocaleString("ko-KR")}</td>
                    <td className="px-2 text-right tabular-nums">{(row?.last_7_days ?? 0).toLocaleString("ko-KR")}</td>
                    <td className="pl-2 text-right tabular-nums">{(row?.last_30_days ?? 0).toLocaleString("ko-KR")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : null}
    </section>
  );
}
