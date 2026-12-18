// Push only. Do not cache authenticated admin pages, data or tokens.
self.addEventListener("push", (event) => {
  let payload;
  try { payload = event.data?.json(); } catch { return; }
  if (typeof payload?.body !== "string" || !/^[a-f0-9]{64}$/.test(payload.id)) return;
  event.waitUntil(self.registration.showNotification("맘픽 인스타그램", {
    body: payload.body.slice(0, 240), tag: payload.id, icon: "/icon-192.png", lang: "ko",
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL("/instagram#alerts", self.location.origin);
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((w) => new URL(w.url).pathname === url.pathname);
    if (!existing) return self.clients.openWindow(url.href);
    await existing.focus();
    return existing.navigate(url.href);
  })());
});
