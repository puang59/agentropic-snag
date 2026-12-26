// Dates are plain "YYYY-MM-DD" strings. They sort correctly as text and avoid time zone bugs.

const DAY = 86_400_000;

/** Today in India, where the sites are (servers often run on UTC), or the pinned SNAG_TODAY so demos and tests always give the same result. */
export function today(): string {
  return process.env.SNAG_TODAY || new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY);
}

/** Rejects bad formats and impossible dates such as 2026-02-31. */
export function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

export function weekday(date: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(Date.parse(date));
}

/** "Mon 28 Dec" */
export function shortDate(date: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
  }).format(Date.parse(date)).replace(",", "");
}

/** The first Monday after the given date. */
export function nextMonday(date: string): string {
  const day = new Date(Date.parse(date)).getUTCDay(); // 0 is Sunday
  return addDays(date, (8 - day) % 7 || 7);
}
