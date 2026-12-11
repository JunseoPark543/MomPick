// AI의 응답은 외부 입력으로 취급한다. 작성자와 동네는 받지 않는다.
export type CommunityAction = {
  type: "community";
  board: "local" | "cohort";
  category: "question" | "info" | "daily" | "recommend";
  title: string;
  body: string;
};

export type UsedAction = {
  type: "used";
  title: string;
  description: string;
  category: "stroller" | "carseat" | "carrier" | "toy" | "clothes" | "feeding" | "book" | "etc";
  price: number;
  condition: "new" | "like_new" | "good" | "used";
};

export type AgentAction = CommunityAction | UsedAction;

function validText(value: unknown, max: number, required = true): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if ((required && !text) || Array.from(text).length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(text)) return null;
  return text;
}

function oneOf<const T extends readonly string[]>(value: unknown, choices: T): T[number] | null {
  return typeof value === "string" && choices.includes(value) ? value as T[number] : null;
}

/** 유효하지 않거나 필수 정보가 빠진 응답은 절대로 게시 대상으로 취급하지 않는다. */
export function validateAction(input: unknown): AgentAction | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const data = input as Record<string, unknown>;
  if (data.type === "community") {
    const board = oneOf(data.board, ["local", "cohort"] as const);
    const category = oneOf(data.category, ["question", "info", "daily", "recommend"] as const);
    const title = validText(data.title, 60);
    const body = validText(data.body, 3000);
    return board && category && title && body ? { type: "community", board, category, title, body } : null;
  }
  if (data.type === "used") {
    const title = validText(data.title, 60);
    const description = validText(data.description, 2000, false);
    const category = oneOf(data.category, ["stroller", "carseat", "carrier", "toy", "clothes", "feeding", "book", "etc"] as const);
    const condition = oneOf(data.condition, ["new", "like_new", "good", "used"] as const);
    const price = data.price;
    if (!title || description === null || !category || !condition || typeof price !== "number" || !Number.isSafeInteger(price) || price < 0 || price > 100000000) return null;
    return { type: "used", title, description, category, price, condition };
  }
  return null;
}
