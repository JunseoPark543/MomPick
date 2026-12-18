// Local only. Keep the bot credential out of command history, the browser and the repository.
import { createECDH, randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { setTimeout as wait } from "node:timers/promises";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

const folder = new URL("../local-data/instagram-alerts/", import.meta.url);
const path = fileURLToPath(new URL(".env.local", folder));

async function readToken() {
  if (!process.stdin.isTTY) throw new Error("터미널에서 실행해 주세요.");
  console.log("맘픽 · 텔레그램 개인 대화 연결");
  console.log("@BotFather에서 받은 봇 토큰을 여기에 붙여넣고 Enter를 누르세요. 화면에는 표시되지 않아요.");
  const silent = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const prompt = createInterface({ input: process.stdin, output: silent, terminal: true, historySize: 0 });
  try { return (await prompt.question("")).trim(); }
  finally { prompt.close(); }
}

async function pair() {
  const token = await readToken();
  if (!/^\d+:[a-zA-Z0-9_-]{30,}$/.test(token)) throw new Error("봇 토큰의 형식을 확인해 주세요.");
  async function api(method, body = {}) {
    const result = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
      method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
    }).then((r) => r.json()).catch(() => null);
    if (result?.ok !== true) throw new Error("텔레그램에 연결하지 못했어요. 토큰과 전용 봇 사용 여부를 확인해 주세요.");
    return result.result;
  }
  const bot = await api("getMe");
  if (!bot.is_bot || !/^[a-zA-Z0-9_]+$/.test(bot.username) || (await api("getWebhookInfo")).url) {
    throw new Error("다른 서비스에 연결되지 않은 맘픽 전용 봇을 사용해 주세요.");
  }
  const nonce = randomBytes(18).toString("base64url");
  const code = randomBytes(6).toString("hex");
  console.log("\n5분 안에 아래 방법 중 하나만 진행하세요. 링크와 코드는 공유하지 마세요.");
  console.log("1. PC에서 아래 링크를 Ctrl+클릭하고 텔레그램에서 시작을 누르세요.");
  console.log("https://t.me/" + bot.username + "?start=" + nonce);
  console.log("\n2. 휴대폰에서 @" + bot.username + " 봇과의 개인 대화를 열고 아래 일회용 코드만 보내세요.");
  console.log(code);
  console.log("봇 토큰은 절대 텔레그램 대화에 보내지 마세요. 연결을 기다리는 중입니다.");
  const until = Date.now() + 300000;
  let offset;
  while (Date.now() < until) {
    const updates = await api("getUpdates", { timeout: 8, offset, allowed_updates: ["message"] });
    for (const update of updates) {
      offset = update.update_id + 1;
      const m = update.message;
      if (Date.now() < until && m?.chat?.type === "private" && !m.from?.is_bot && m.from?.id === m.chat.id &&
          Number.isSafeInteger(m.chat.id) && m.chat.id > 0 &&
          (m.text === "/start " + nonce || m.text?.trim().toLowerCase() === code)) {
        const current = parseEnv(readFileSync(path, "utf8"));
        if (current.INSTAGRAM_TELEGRAM_BOT_TOKEN || current.INSTAGRAM_TELEGRAM_CHAT_ID) {
          throw new Error("이미 저장된 텔레그램 연결이 있어요. 기존 정보를 유지합니다.");
        }
        appendFileSync(path, "\nINSTAGRAM_TELEGRAM_BOT_TOKEN=" + token + "\nINSTAGRAM_TELEGRAM_CHAT_ID=" + m.chat.id + "\n");
        console.log("개인 대화 연결 정보를 이 PC에 저장했어요. 봇이 메시지를 보내지는 않았어요.");
        return;
      }
    }
    await wait(300);
  }
  throw new Error("연결 시간이 지났어요. 다시 실행해 주세요.");
}

async function main() {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const env = parseEnv(existsSync(path) ? readFileSync(path, "utf8") : "");
  const key = createECDH("prime256v1");
  if (env.INSTAGRAM_PUSH_PUBLIC_KEY || env.INSTAGRAM_PUSH_PRIVATE_KEY) {
    try { key.setPrivateKey(Buffer.from(env.INSTAGRAM_PUSH_PRIVATE_KEY ?? "", "base64url")); }
    catch { throw new Error("저장된 푸시 비밀 키를 확인해 주세요."); }
    if (key.getPublicKey("base64url") !== env.INSTAGRAM_PUSH_PUBLIC_KEY) throw new Error("푸시 키가 일치하지 않아요.");
    console.log("기존 웹 푸시 키를 유지했어요.");
  } else {
    key.generateKeys();
    const secret = Buffer.alloc(32);
    key.getPrivateKey().copy(secret, 32 - key.getPrivateKey().length);
    appendFileSync(path, "\nINSTAGRAM_PUSH_PUBLIC_KEY=" + key.getPublicKey("base64url") +
      "\nINSTAGRAM_PUSH_PRIVATE_KEY=" + secret.toString("base64url") + "\n", { mode: 0o600 });
    console.log("웹 푸시 키를 이 PC에 저장했어요.");
  }
  if (process.argv.includes("--web-only")) return;
  if (env.INSTAGRAM_TELEGRAM_BOT_TOKEN || env.INSTAGRAM_TELEGRAM_CHAT_ID) {
    console.log("기존 텔레그램 연결 정보를 유지했어요.");
    return;
  }
  await pair();
}
main().catch((error) => {
  console.error(error?.message?.startsWith("봇") || /^[가-힣]/.test(error?.message) ? error.message : "연결 정보를 확인해 주세요.");
  process.exitCode = 1;
});
