/** Date helpers shared by the crawler, the Next.js app and the static site. */

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * A deadline counts as passed only once the day is over everywhere on Earth
 * (UTC-12, "anywhere on Earth"), so nobody loses their last day to apply.
 */
export function aoeToday(now: Date = new Date()): string {
  return todayIso(new Date(now.getTime() - 12 * 3600_000));
}

export function isExpired(deadline: string | null | undefined, now: Date = new Date()): boolean {
  return Boolean(deadline && deadline.slice(0, 10) < aoeToday(now));
}

/** Whole days until the deadline, or null without a usable one. */
export function daysUntil(deadline: string | null | undefined, now: Date = new Date()): number | null {
  if (!deadline) return null;
  const end = Date.parse(`${deadline.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(end)) return null;
  return Math.round((end - Date.parse(`${aoeToday(now)}T00:00:00Z`)) / 86_400_000);
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
