import { Badge, PageTitle } from "@/components/ui";
import DmLiveTest from "./DmLiveTest";
import GeminiPreview from "./GeminiPreview";
import DmSettings from "./DmSettings";
import SchedulePreview from "./SchedulePreview";
import CollaborationSettings from "./CollaborationSettings";
import InstagramAlerts from "./InstagramAlerts";
import ReplyNow from "./ReplyNow";

export default function InstagramDmPreview() {
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="인스타그램" description="@mompik_2026" right={<Badge tone="brand">로컬 테스트</Badge>} />
      <ReplyNow />
      <InstagramAlerts />
      <CollaborationSettings />
      <DmSettings />
      <SchedulePreview />
      <DmLiveTest />
      <GeminiPreview />
    </div>
  );
}
