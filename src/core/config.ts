import { assertValidTimezone } from "./time.js";

export interface Config {
  timezone: string;
  dailyGoalMinutes: number;
  dbPath: string;
}

export const DEFAULT_CONFIG: Config = {
  timezone: "UTC",
  dailyGoalMinutes: 25,
  dbPath: "./study-streak.db",
};

/** Parse settings from an env-like object. Throws on invalid values instead of guessing. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const timezone = env.STREAK_TZ?.trim() || DEFAULT_CONFIG.timezone;
  assertValidTimezone(timezone);

  let dailyGoalMinutes = DEFAULT_CONFIG.dailyGoalMinutes;
  const rawGoal = env.DAILY_GOAL_MINUTES?.trim();
  if (rawGoal) {
    const n = Number(rawGoal);
    if (!Number.isInteger(n) || n < 1 || n > 600) {
      throw new Error(`DAILY_GOAL_MINUTES must be an integer from 1 to 600, got "${rawGoal}"`);
    }
    dailyGoalMinutes = n;
  }

  return {
    timezone,
    dailyGoalMinutes,
    dbPath: env.DB_PATH?.trim() || DEFAULT_CONFIG.dbPath,
  };
}
