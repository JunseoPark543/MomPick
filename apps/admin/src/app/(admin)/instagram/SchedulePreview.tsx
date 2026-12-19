"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { dailyReplyTimes } from "../../../../../../supabase/functions/_shared/instagram-dm-schedule";

export default function SchedulePreview() {
  const [times, setTimes] = useState<string[]>([]);
  useEffect(() => {
    const timer = setTimeout(() => {
      const day = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
      setTimes(dailyReplyTimes(day));
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  return <Card className="mt-5 space-y-2">
    <h2 className="text-lg font-bold">예약 시간 예시</h2>
    <p className="text-sm text-muted">로컬 미리보기입니다. 실제 시간은 운영 서버에서 매일 정해집니다.</p>
    <p className="text-sm">{times.map((time) => new Date(time).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" })).join(" · ")}</p>
    <p className="text-sm text-muted">공동게시물과 일반 DM은 오전 8시부터 오후 11시 59분 사이에 하루 다섯 번, 켜 둔 기능만 실행해요.</p>
  </Card>;
}
