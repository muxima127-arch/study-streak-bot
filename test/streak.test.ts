import assert from "node:assert/strict";
import { test } from "node:test";
import { computeStreak } from "../src/core/streak.js";

const GOAL = 25 * 60;
const days = (o: Record<string, number>) => new Map(Object.entries(o));

test("counts consecutive qualifying days ending today", () => {
  const r = computeStreak(days({ "2026-03-02": GOAL, "2026-03-03": GOAL + 60, "2026-03-04": GOAL }), "2026-03-04", GOAL);
  assert.equal(r.current, 3);
  assert.equal(r.longest, 3);
  assert.equal(r.atRisk, false);
});

test("a gap day breaks the current streak but keeps the best one", () => {
  const r = computeStreak(
    days({ "2026-03-01": GOAL, "2026-03-02": GOAL, "2026-03-03": GOAL, "2026-03-05": GOAL }),
    "2026-03-05",
    GOAL,
  );
  assert.equal(r.current, 1);
  assert.equal(r.longest, 3);
});

test("today not done yet does not break the streak, and is flagged at risk", () => {
  const r = computeStreak(days({ "2026-03-03": GOAL, "2026-03-04": GOAL, "2026-03-05": 300 }), "2026-03-05", GOAL);
  assert.equal(r.current, 2);
  assert.equal(r.atRisk, true);
  assert.equal(r.todaySeconds, 300);
});

test("missing yesterday and today means the streak is over", () => {
  const r = computeStreak(days({ "2026-03-01": GOAL, "2026-03-02": GOAL }), "2026-03-05", GOAL);
  assert.equal(r.current, 0);
  assert.equal(r.longest, 2);
  assert.equal(r.atRisk, false);
});

test("goal threshold is inclusive: exactly the goal counts, one second less does not", () => {
  assert.equal(computeStreak(days({ "2026-03-05": GOAL }), "2026-03-05", GOAL).current, 1);
  assert.equal(computeStreak(days({ "2026-03-05": GOAL - 1 }), "2026-03-05", GOAL).current, 0);
});

test("streak spans a month and a year boundary", () => {
  const r = computeStreak(
    days({ "2025-12-30": GOAL, "2025-12-31": GOAL, "2026-01-01": GOAL }),
    "2026-01-01",
    GOAL,
  );
  assert.equal(r.current, 3);
});

test("empty history gives zeros, and a non-positive goal is rejected", () => {
  const r = computeStreak(new Map(), "2026-03-05", GOAL);
  assert.deepEqual([r.current, r.longest, r.atRisk, r.todaySeconds], [0, 0, false, 0]);
  assert.throws(() => computeStreak(new Map(), "2026-03-05", 0), /goalSeconds/);
});
