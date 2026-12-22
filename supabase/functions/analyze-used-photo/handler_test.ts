import { handlePhotoAnalysis, type PhotoConfig } from "./handler.ts";

const config: PhotoConfig = {
  cleanPhoto: image => image === imageBase64 ? image : null,
  enabled: true, supabaseUrl: "https://local.invalid", publishableKey: "test-public",
  geminiKey: "test-provider", model: "test-model",
};
const imageBase64 = btoa("\xff\xd8\xff\xe0test\xff\xd9");
const proposed = { title: "아기 놀이 매트", brand: null, model: null, category: "toy" };
function request(body: unknown = { imageBase64 }, token = "Bearer test-session") {
  return new Request("https://local.invalid/functions/v1/analyze-used-photo", {
    method: "POST", headers: { "content-type": "application/json", authorization: token }, body: JSON.stringify(body),
  });
}
function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error("Unexpected value");
}
function backend(handlers: ((url: URL, init: RequestInit) => Response)[]): typeof fetch {
  let index = 0;
  return (url, init) => {
    const handler = handlers[index++];
    if (!handler) throw new Error("Unexpected outbound request");
    return Promise.resolve(handler(new URL(String(url)), init!));
  };
}
function session(url: URL, init: RequestInit) {
  equal(url.href, "https://local.invalid/auth/v1/user");
  equal(new Headers(init.headers).get("authorization"), "Bearer test-session");
  equal(new Headers(init.headers).get("apikey"), "test-public");
  return Response.json({ id: "signed-in-buyer", is_anonymous: false });
}
function reserve(url: URL, init: RequestInit) {
  equal(url.href, "https://local.invalid/rest/v1/rpc/reserve_used_photo_analysis_status");
  equal(new Headers(init.headers).get("authorization"), "Bearer test-session");
  equal(init.method, "POST");
  equal(init.body, "{}");
  return Response.json("ok");
}
function candidate(fields: unknown) {
  return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(fields) }] } }] });
}

Deno.test("the authenticated caller reserves a slot before Gemini receives the JPEG; only the draft fields are returned", async () => {
  let calls = 0;
  const response = await handlePhotoAnalysis(request({ imageBase64, user_id: "ignore-this" }), config, backend([
    session, reserve, (url, init) => {
      calls++;
      equal(url.href, "https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent");
      equal(new Headers(init.headers).get("authorization"), null);
      equal(new Headers(init.headers).get("x-goog-api-key"), "test-provider");
      const sent = JSON.parse(String(init.body));
      equal(sent.contents[0].parts[0].inlineData, { mimeType: "image/jpeg", data: imageBase64 });
      equal(sent.generationConfig.responseMimeType, "application/json");
      return candidate({ ...proposed, price: 11000, title: " 아기 놀이 매트 " });
    },
  ]));
  equal(response.status, 200);
  equal(await response.json(), proposed);
  equal(calls, 1);
});

Deno.test("preflight, missing/invalid authentication and anonymous sign-in never reach the provider", async () => {
  const preflight = await handlePhotoAnalysis(new Request("https://local.invalid", { method: "OPTIONS" }), config, backend([]));
  equal(preflight.status, 204);
  equal(preflight.headers.get("access-control-allow-methods"), "POST, OPTIONS");
  equal((await handlePhotoAnalysis(request({}, ""), config, backend([]))).status, 401);
  equal((await handlePhotoAnalysis(request(), config, backend([() => new Response(null, { status: 403 })]))).status, 401);
  equal((await handlePhotoAnalysis(request(), config, backend([() => Response.json({ id: "guest", is_anonymous: true })]))).status, 401);
  equal((await handlePhotoAnalysis(request(), { ...config, enabled: false }, backend([]))).status, 503);
});

Deno.test("only size-limited base64 JPEG bodies reserve a slot", async () => {
  for (const [body, status] of [
    [{ imageBase64: "https://untrusted.invalid/photo.jpg" }, 400],
    [{ imageBase64: btoa("plain text") }, 400],
    [{ imageBase64: "=" }, 400],
    [{ imageBase64: "A".repeat(3 * 1024 * 1024) }, 413],
  ] as const) {
    equal((await handlePhotoAnalysis(request(body), config, backend([session]))).status, status);
  }
});

Deno.test("quota denial and service errors stop before the provider; provider errors remain private", async () => {
  for (const [response, expected] of [
    [Response.json("daily_limit"), 429], [Response.json("unavailable"), 503],
    [Response.json(null), 503], [new Response(null, { status: 503 }), 503],
  ] as const) {
    equal((await handlePhotoAnalysis(request(), config, backend([session, () => response]))).status, expected);
  }
  const failure = await handlePhotoAnalysis(request(), config, backend([session, reserve, () => new Response("private detail", { status: 429 })]));
  equal(failure.status, 503);
  equal((await failure.json()).code, "unavailable");
});

Deno.test("response schema excludes invented categories, invalid types and blocked candidates; uncertainty stays editable", async () => {
  for (const invalid of [
    candidate({ ...proposed, category: "unknown" }), candidate({ ...proposed, model: 12 }),
    Response.json({ candidates: [{ finishReason: "SAFETY" }] }), candidate({ ...proposed, title: "line\nbreak" }),
  ]) {
    equal((await handlePhotoAnalysis(request(), config, backend([session, reserve, () => invalid]))).status, 502);
  }
  const blank = { title: "", model: null, brand: null, category: null };
  const unknown = await handlePhotoAnalysis(request(), config, backend([session, reserve, () => candidate(blank)]));
  equal(unknown.status, 200);
  equal((await unknown.json()).category, null);
});

Deno.test("appearance stays editable and provider usage is recorded without image or account data", async () => {
  let recorded = false;
  const fields = { ...proposed, appearance: "노란 별 모양 장식" };
  const result = await handlePhotoAnalysis(request(), { ...config, measure: (metric) => {
    equal(Object.keys(metric).sort(), ["input", "latency", "ok", "output"]);
    equal(metric.input, 20);
    equal(metric.output, 12);
    equal(metric.ok, true);
    recorded = true;
    return Promise.resolve();
  } }, backend([session, reserve, () => Response.json({
    usageMetadata: { promptTokenCount: 20, totalTokenCount: 32 },
    candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify(fields) }] } }],
  })]));
  equal(await result.json(), fields);
  equal(recorded, true);
});

Deno.test("provider timeout remains retryable even when metering is unavailable", async () => {
  let measured = false;
  const result = await handlePhotoAnalysis(request(), { ...config, measure: (metric) => {
    equal(metric.ok, false);
    measured = true;
    return Promise.reject(new Error("offline"));
  } }, backend([session, reserve, () => { throw new DOMException("timeout", "TimeoutError"); }]));
  equal(measured, true);
  equal(result.status, 504);
  equal((await result.json()).code, "timeout");
});
