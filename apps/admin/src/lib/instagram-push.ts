import { supabase } from "@/lib/supabase";

const devices = "instagram_push_subscriptions";

export function pushSupported() {
  return window.isSecureContext && "Notification" in window && "PushManager" in window && "serviceWorker" in navigator;
}

async function current() {
  if (!pushSupported()) return null;
  const worker = await navigator.serviceWorker.getRegistration("/");
  return (await worker?.pushManager.getSubscription()) ?? null;
}

async function storedId(subscription: PushSubscription) {
  // Fetch only this admin's rows via RLS. Never put an endpoint in a URL or log.
  const { data, error } = await supabase().from(devices).select("id,endpoint");
  if (error) throw new Error("기기 등록 상태를 확인할 수 없어요.");
  return data.find((item) => item.endpoint === subscription.endpoint)?.id;
}

function sameKey(subscription: PushSubscription, publicKey: string) {
  const bytes = subscription.options.applicationServerKey;
  return bytes && btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "") === publicKey;
}

export async function deviceStatus(publicKey: string | null) {
  if (!pushSupported()) return "unsupported";
  const subscription = await current();
  if (subscription && await storedId(subscription)) {
    return !publicKey || sameKey(subscription, publicKey) ? "registered" : "outdated";
  }
  return Notification.permission === "denied" ? "denied" : "off";
}

export async function unregisterPush() {
  const subscription = await current();
  if (!subscription) return;
  try {
    const id = await storedId(subscription);
    if (id) {
      const { error } = await supabase().from(devices).delete().eq("id", id);
      if (error) throw new Error("기기 등록을 해제하지 못했어요.");
    }
  } finally {
    await subscription.unsubscribe();
  }
}

export async function registerPush(publicKey: string) {
  if (!pushSupported() || await Notification.requestPermission() !== "granted") {
    throw new Error("브라우저에서 이 사이트 알림을 허용해 주세요.");
  }
  const existing = await current();
  if (existing && sameKey(existing, publicKey) && await storedId(existing)) return;
  if (existing) await unregisterPush();
  await navigator.serviceWorker.register("/instagram-push.js", { scope: "/", updateViaCache: "none" });
  const worker = await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(publicKey.replaceAll("-", "+").replaceAll("_", "/") + "="), (c) => c.charCodeAt(0));
  const sub = await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  try {
    const { keys } = sub.toJSON();
    if (!keys?.p256dh || !keys.auth) throw new Error("구독 정보를 확인할 수 없어요.");
    const { error } = await supabase().from(devices).insert({ endpoint: sub.endpoint, p256dh: keys.p256dh, auth_key: keys.auth });
    if (error) throw new Error("기기를 등록하지 못했어요.");
  } catch (e) {
    await sub.unsubscribe();
    throw e;
  }
}
