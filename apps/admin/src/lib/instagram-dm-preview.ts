export const DM_PREVIEW_MESSAGE_LIMIT = 9;
export const DM_PREVIEW_TEXT_LIMIT = 400;
export const DM_PREVIEW_ACCOUNT = "@mompik_2026";

export type DmPreviewMessage = {
  role: "user" | "assistant";
  content: string;
};

export const DM_PREVIEW_OUTREACH: DmPreviewMessage = {
  role: "assistant",
  content: `안녕하세요, 맘픽입니다. 아기 게시물을 올리실 때 맘픽 계정(${DM_PREVIEW_ACCOUNT})을 공동 작업자로 초대해 주실 수 있을까요?`,
};
