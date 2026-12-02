import { notFound } from "next/navigation";

import InstagramDmPreview from "./DmPreview";

// 이 화면은 관리자 세션 확인이 끝난 뒤 표시된다.
export const instant = false;

export default function InstagramPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  return <InstagramDmPreview />;
}
