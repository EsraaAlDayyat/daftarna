import type { Strings } from "@daftarna/core/i18n";

const DAY = 86_400_000;

/** Whole days since a moment, counted by calendar day. */
export function daysSince(ms: number, now = Date.now()): number {
  const start = (x: number) => new Date(new Date(x).toDateString()).getTime();
  return Math.max(0, Math.round((start(now) - start(ms)) / DAY));
}

/** "اليوم", "أمس", or "منذ ٣ أيام". */
export function ago(ms: number, t: Strings): string {
  const d = daysSince(ms);
  return d === 0 ? t.today : d === 1 ? t.yesterday : t.daysAgo(d);
}
