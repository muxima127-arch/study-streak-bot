import { type DayKey, prevDay } from "./time.js";

export interface StreakResult {
  /** Consecutive qualifying days ending today, or yesterday if today is not done yet. */
  current: number;
  longest: number;
  /** True when today does not qualify yet but yesterday did: the streak ends tonight if no focus is logged. */
  atRisk: boolean;
  todaySeconds: number;
  goalSeconds: number;
}

/**
 * Pure streak calculation.
 * A day qualifies when its focus seconds are >= goalSeconds (and goalSeconds > 0).
 * Today never breaks a streak by itself: until it qualifies, the streak is
 * counted up to yesterday.
 */
export function computeStreak(
  secondsByDay: ReadonlyMap<DayKey, number>,
  today: DayKey,
  goalSeconds: number,
): StreakResult {
  if (!(goalSeconds > 0)) throw new Error("goalSeconds must be > 0");
  const qualifies = (d: DayKey) => (secondsByDay.get(d) ?? 0) >= goalSeconds;

  const todayOk = qualifies(today);
  let cursor = todayOk ? today : prevDay(today);
  let current = 0;
  while (qualifies(cursor)) {
    current++;
    cursor = prevDay(cursor);
  }

  const days = [...secondsByDay.keys()].filter(qualifies).sort();
  let longest = 0;
  let run = 0;
  let last: DayKey | null = null;
  for (const d of days) {
    run = last !== null && prevDay(d) === last ? run + 1 : 1;
    longest = Math.max(longest, run);
    last = d;
  }

  return {
    current,
    longest: Math.max(longest, current),
    atRisk: !todayOk && qualifies(prevDay(today)),
    todaySeconds: secondsByDay.get(today) ?? 0,
    goalSeconds,
  };
}
