export const DM_MODELS = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite"] as const;
export type DmModel = typeof DM_MODELS[number];
export const DEFAULT_DM_MODEL: DmModel = "gemini-3.5-flash-lite";
export type InstagramDmSettings = { tone: string; guidance: string; model: DmModel };
export const DM_SETTINGS_LIMIT = 8000;

export function validDmSettings(value: unknown): value is InstagramDmSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return typeof item.tone === "string" && typeof item.guidance === "string"
    && DM_MODELS.some((model) => model === item.model)
    && item.tone.length <= DM_SETTINGS_LIMIT && item.guidance.length <= DM_SETTINGS_LIMIT;
}

export function hasDmInstructions(settings: InstagramDmSettings): boolean {
  return !!(settings.tone.trim() || settings.guidance.trim());
}

export function formatDmInstructions(settings: InstagramDmSettings): string {
  return `당신은 맘픽의 인스타그램 자동 상담입니다. 아래 운영자 설정에 따라 한국어로 답장하세요.\n\n말투와 작성 방식:\n${settings.tone}\n\n답장 조건과 안내 내용:\n${settings.guidance}`;
}
