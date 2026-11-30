import assert from "node:assert/strict";
import { test } from "node:test";
import { assertValidTimezone, dayKey, prevDay, splitSecondsByDay } from "../src/core/time.js";

const t = (iso: string) => Date.parse(iso);

test("dayKey follows the configured timezone, not the machine", () => {
  const instant = t("2026-03-05T03:00:00Z");
  assert.equal(dayKey(instant, "UTC"), "2026-03-05");
  assert.equal(dayKey(instant, "America/Los_Angeles"), "2026-03-04");
  assert.equal(dayKey(instant, "Asia/Tokyo"), "2026-03-05");
});

test("dayKey handles the DST change in Lisbon", () => {
  // Clocks go forward at 01:00 UTC on 2026-03-29, so 23:30 UTC is already the next local day.
  assert.equal(dayKey(t("2026-03-28T23:30:00Z"), "Europe/Lisbon"), "2026-03-28");
  assert.equal(dayKey(t("2026-03-29T23:30:00Z"), "Europe/Lisbon"), "2026-03-30");
});

test("prevDay crosses month, year and leap day", () => {
  assert.equal(prevDay("2026-03-01"), "2026-02-28");
  assert.equal(prevDay("2028-03-01"), "2028-02-29");
  assert.equal(prevDay("2026-01-01"), "2025-12-31");
});

test("splitSecondsByDay credits a session that crosses midnight to both days", () => {
  const m = splitSecondsByDay(t("2026-03-04T23:50:00Z"), t("2026-03-05T00:20:00Z"), "UTC");
  assert.equal(m.get("2026-03-04"), 600);
  assert.equal(m.get("2026-03-05"), 1200);
});

test("splitSecondsByDay uses the timezone to place the boundary", () => {
  // 23:50 UTC is 15:50 in Los Angeles: the whole session is one local day.
  const m = splitSecondsByDay(t("2026-03-04T23:50:00Z"), t("2026-03-05T00:20:00Z"), "America/Los_Angeles");
  assert.deepEqual([...m.entries()], [["2026-03-04", 1800]]);
});

test("splitSecondsByDay returns nothing for an empty or reversed interval and keeps sub-minute remainders", () => {
  assert.equal(splitSecondsByDay(1000, 1000, "UTC").size, 0);
  assert.equal(splitSecondsByDay(2000, 1000, "UTC").size, 0);
  const m = splitSecondsByDay(t("2026-03-04T10:00:00Z"), t("2026-03-04T10:00:45Z"), "UTC");
  assert.equal(m.get("2026-03-04"), 45);
});

test("assertValidTimezone rejects unknown zones", () => {
  assert.doesNotThrow(() => assertValidTimezone("Europe/Lisbon"));
  assert.throws(() => assertValidTimezone("Mars/Olympus"), /Invalid timezone/);
});
