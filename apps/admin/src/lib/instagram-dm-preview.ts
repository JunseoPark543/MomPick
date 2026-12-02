export const DM_PREVIEW_MESSAGE_LIMIT = 9;
export const DM_PREVIEW_TEXT_LIMIT = 400;

export type DmPreviewMessage = {
  role: "user" | "assistant";
  content: string;
};
