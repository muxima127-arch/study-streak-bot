/**
 * Day boundaries. A "day" is a calendar date in one IANA timezone (default UTC).
 * Everything that decides streaks goes through dayKey(), so the timezone rule
 * lives in exactly one place.
 */

export type DayKey = string; // "YYYY-MM-DD"

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    // en-CA gives YYYY-MM-DD; throws RangeError for an unknown timezone.
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

export function assertValidTimezone(tz: string): void {
  try {
    formatterFor(tz);
  } catch {
    throw new Error(`Invalid timezone: ${tz}`);
  }
}

/** Calendar date of an instant (epoch ms) in the given timezone. */
export function dayKey(epochMs: number, tz: string): DayKey {
  return formatterFor(tz).format(new Date(epochMs));
}

/** Previous calendar date. Pure date arithmetic, independent of timezone. */
export function prevDay(day: DayKey): DayKey {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(y, m - 1, d - 1));
  return dt.toISOString().slice(0, 10);
}

/**
 * Split [startMs, endMs) into seconds per calendar day. Walks the interval in
 * one-minute steps and assigns each step to the day it starts in, so a session
 * that crosses local midnight (or a DST change) is credited to the right days.
 */
export function splitSecondsByDay(
  startMs: number,
  endMs: number,
  tz: string,
): Map<DayKey, number> {
  const out = new Map<DayKey, number>();
  if (endMs <= startMs) return out;
  const STEP = 60_000;
  let t = startMs;
  while (t < endMs) {
    const next = Math.min(t + STEP, endMs);
    const key = dayKey(t, tz);
    out.set(key, (out.get(key) ?? 0) + Math.round((next - t) / 1000));
    t = next;
  }
  return out;
}
