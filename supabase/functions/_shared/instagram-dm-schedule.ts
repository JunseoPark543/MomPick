/** Five random, evenly distributed minutes during 08:00–23:59 Korean time. */
export function dailyReplyTimes(day: string, random: () => number = Math.random): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Invalid date");
  const midnight = new Date(`${day}T00:00:00+09:00`);
  if (!Number.isFinite(midnight.getTime()) || new Date(midnight.getTime() + 9 * 3600_000).toISOString().slice(0, 10) !== day) throw new Error("Invalid date");
  let previous = -1;
  return Array.from({ length: 5 }, (_, index) => {
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error("Invalid random value");
    const start = 8 * 60 + index * 192;
    const earliest = Math.max(start, previous + 60);
    const minute = earliest + Math.floor(value * (start + 192 - earliest));
    previous = minute;
    return new Date(midnight.getTime() + minute * 60_000).toISOString();
  });
}

export function withinReplyHours(instant: number): boolean {
  const korea = new Date(instant + 9 * 60 * 60 * 1000);
  return korea.getUTCHours() >= 8;
}
