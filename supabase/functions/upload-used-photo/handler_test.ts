import assert from "node:assert/strict";
import jpeg from "npm:jpeg-js@0.4.4";
import { cleanAnalysisJpeg, cleanJpeg } from "../_shared/checked-jpeg.ts";
import { upload } from "./handler.ts";

const member = "41111111-1111-4111-8111-111111111111";
const config = { url: "https://local.invalid", publicKey: "example", storageKey: "local-storage" };
const image = jpeg.encode({ data: new Uint8Array(16 * 16 * 4).fill(100), width: 16, height: 16 }, 80).data;
const label = new TextEncoder().encode("Exif\0\0GPS-TEST");
const original = new Uint8Array([255, 216, 255, 225, 0, label.length + 2, ...label, ...image.slice(2)]);
function request(bytes: Uint8Array, mime = "image/jpeg") {
  return new Request(config.url, { method: "POST", body: new Uint8Array(bytes),
    headers: { "content-type": mime, authorization: "Bearer local-test" } });
}
Deno.test("서버에서 픽셀만 저장하고 AI 전송에서도 원본 EXIF를 제거", async () => {
  let stored = 0;
  const answer = await upload(request(original), config, (url, init) => {
    if (String(url).endsWith("/auth/v1/user")) return Promise.resolve(Response.json({ id: member }));
    assert.ok(String(url).startsWith(config.url + "/storage/v1/object/used-images/" + member + "/"));
    assert.ok(init?.body instanceof Uint8Array);
    assert.equal(jpeg.decode(init.body).width, 16);
    assert.equal(new TextDecoder().decode(init.body).includes("GPS-TEST"), false);
    stored++;
    return Promise.resolve(Response.json({}));
  });
  assert.equal(answer.status, 200);
  assert.equal(stored, 1);
  assert.ok((await answer.json()).path.startsWith(member + "/"));
  const cleaned = cleanAnalysisJpeg(btoa(String.fromCharCode(...original)));
  assert.ok(cleaned && !atob(cleaned).includes("GPS-TEST"));
});
Deno.test("손상·위장·용량 초과와 로그인 없는 업로드 차단", async () => {
  const fake = new Uint8Array([255,216,255,224,0,2,255,217]);
  assert.equal(cleanJpeg(fake, 9999), null);
  assert.equal(cleanJpeg(original, 100), null);
  const auth = (url: unknown) => {
    assert.equal(String(url), config.url + "/auth/v1/user");
    return Promise.resolve(Response.json({ id: member }));
  };
  assert.equal((await upload(request(fake), config, auth)).status, 400);
  assert.equal((await upload(request(original, "image/png"), config, auth)).status, 415);
  assert.equal((await upload(request(new Uint8Array(5242881)), config, auth)).status, 413);
  assert.equal((await upload(new Request(config.url, { method: "POST" }), config, auth)).status, 401);
  assert.equal((await upload(request(original), config,
    () => Promise.resolve(Response.json({ id: member, is_anonymous: true })))).status, 401);
});
