import assert from "node:assert/strict";
import { test } from "node:test";
import { loadConfig } from "../src/core/config.js";

test("defaults to UTC, 25 minutes and a local db file", () => {
  assert.deepEqual(loadConfig({}), { timezone: "UTC", dailyGoalMinutes: 25, dbPath: "./study-streak.db" });
});

test("reads values from the environment", () => {
  const c = loadConfig({ STREAK_TZ: "Europe/Lisbon", DAILY_GOAL_MINUTES: "40", DB_PATH: "/data/x.db" });
  assert.deepEqual(c, { timezone: "Europe/Lisbon", dailyGoalMinutes: 40, dbPath: "/data/x.db" });
});

test("rejects an invalid timezone or goal instead of guessing", () => {
  assert.throws(() => loadConfig({ STREAK_TZ: "Nowhere/City" }), /Invalid timezone/);
  assert.throws(() => loadConfig({ DAILY_GOAL_MINUTES: "0" }), /DAILY_GOAL_MINUTES/);
  assert.throws(() => loadConfig({ DAILY_GOAL_MINUTES: "abc" }), /DAILY_GOAL_MINUTES/);
  assert.throws(() => loadConfig({ DAILY_GOAL_MINUTES: "12.5" }), /DAILY_GOAL_MINUTES/);
});
