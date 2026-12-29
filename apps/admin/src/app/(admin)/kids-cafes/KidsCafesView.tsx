"use client";

import { useSearchParams } from "next/navigation";

import KidsCafeList from "./KidsCafeList";
import KidsCafeReview from "./KidsCafeReview";

// 키즈카페 입점: 목록과 한 곳 검토 화면 (?id= 로 고른다)
export default function KidsCafesView() {
  const id = useSearchParams().get("id");
  return id ? <KidsCafeReview key={id} id={id} /> : <KidsCafeList />;
}
