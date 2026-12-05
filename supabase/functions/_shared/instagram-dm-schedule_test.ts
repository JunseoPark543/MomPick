import { dailyReplyTimes, withinReplyHours } from "./instagram-dm-schedule.ts";

Deno.test("five slots span Korean daytime and stay ordered", () => {
  const early = dailyReplyTimes("2026-12-06", () => 0);
  const late = dailyReplyTimes("2026-12-06", () => 0.999999);
  if (early.length !== 5 || early[0] !== "2026-12-05T23:00:00.000Z") throw Error("first slot");
  if (late[4] !== "2026-12-06T14:59:00.000Z") throw Error("last slot");
  if (early.some((time, i) => i > 0 && time <= early[i - 1])) throw Error("order");
  let index = 0;
  const mixed = dailyReplyTimes("2026-12-06", () => index++ % 2 === 0 ? 0.999999 : 0);
  if (mixed.some((time, i) => i > 0 && Date.parse(time) - Date.parse(mixed[i - 1]) < 60 * 60 * 1000)) throw Error("minimum gap");
  const nextDayLateFirst = dailyReplyTimes("2026-12-07", () => 0.999999)[0];
  if (Date.parse(nextDayLateFirst) - Date.parse(early[4]) >= 24 * 60 * 60 * 1000) throw Error("gap");
});

Deno.test("quiet hours follow Korean time including midnight", () => {
  if (withinReplyHours(Date.parse("2026-12-06T00:00:00+09:00"))) throw Error("midnight");
  if (withinReplyHours(Date.parse("2026-12-06T07:59:59+09:00"))) throw Error("before 8");
  if (!withinReplyHours(Date.parse("2026-12-06T08:00:00+09:00"))) throw Error("8am");
  if (!withinReplyHours(Date.parse("2026-12-06T23:59:59+09:00"))) throw Error("before midnight");
});

Deno.test("invalid inputs are rejected", () => {
  for (const day of ["2026-02-30", "not-a-date"]) {
    let failed = false;
    try { dailyReplyTimes(day); } catch { failed = true; }
    if (!failed) throw Error("invalid date accepted");
  }
});
