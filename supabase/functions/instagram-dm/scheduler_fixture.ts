export async function schedulerRequest(job: string, secret: string, time = Date.now()) {
  const stamp = Math.floor(time / 1000);
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(job + ":" + stamp));
  const signature = Array.from(new Uint8Array(mac), (n) => n.toString(16).padStart(2, "0")).join("");
  return new Request("https://local.invalid", {
    method: "POST",
    headers: { "x-mompik-scheduler-key": stamp + ":sha256=" + signature, "x-mompik-job": job },
  });
}
