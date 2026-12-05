import { Badge, PageTitle } from "@/components/ui";
import DmLiveTest from "./DmLiveTest";
import GeminiPreview from "./GeminiPreview";
import DmSettings from "./DmSettings";
import SchedulePreview from "./SchedulePreview";

export default function InstagramDmPreview() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="인스타그램 DM" description="@mompik_2026" right={<Badge tone="brand">로컬 테스트</Badge>} />
      <DmSettings />
      <SchedulePreview />
      <DmLiveTest />
      <GeminiPreview />
    </div>
  );
}
