import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { Config } from "../src/core/config.js";
import { handleCommand } from "../src/core/handler.js";
import { SqliteStore } from "../src/core/sqlite-store.js";

test("state survives a restart: active session, focus days and plan are read back from disk", () => {
  const dir = mkdtempSync(join(tmpdir(), "streak-test-"));
  const dbPath = join(dir, "bot.db");
  const config: Config = { timezone: "UTC", dailyGoalMinutes: 25, dbPath };
  let clock = Date.parse("2026-03-02T09:00:00Z");
  const run = (store: SqliteStore, sub: string, command: "focus" | "streak" | "plan", options = {}) =>
    handleCommand({ store, config, now: () => clock }, { userId: "u1", command, sub, options });

  try {
    // "Process 1"
    const first = new SqliteStore(dbPath);
    run(first, "start", "focus", { minutes: 25 });
    clock += 25 * 60_000;
    run(first, "stop", "focus");
    run(first, "add", "plan", { text: "survive restarts" });
    clock += 60_000;
    run(first, "start", "focus", { minutes: 30 }); // left running on purpose
    first.close();

    // "Process 2": brand new connection to the same file
    clock += 5 * 60_000;
    const second = new SqliteStore(dbPath);
    assert.match(run(second, "show", "streak").text, /Streak: 1 day/);
    assert.match(run(second, "list", "plan").text, /survive restarts/);
    assert.match(run(second, "status", "focus").text, /Focusing for 5m/);
    assert.match(run(second, "stop", "focus").text, /Focus logged: 5m/);

    // deletion is persistent too
    run(second, "delete", "streak", { confirm: true });
    second.close();
    const third = new SqliteStore(dbPath);
    assert.equal(third.getFocusByDay("u1").size, 0);
    assert.equal(third.listPlan("u1", "2026-03-02").length, 0);
    assert.equal(third.getActiveSession("u1"), null);
    third.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("finishSession is atomic: a failing write leaves the active session in place", () => {
  const store = new SqliteStore(":memory:");
  store.startSession("u1", { startedAt: 1, plannedMinutes: 5 });
  const bad = new Map([["2026-03-02", Number.NaN]]); // NaN binds as NULL and violates NOT NULL
  assert.throws(() => store.finishSession("u1", bad));
  assert.deepEqual(store.getActiveSession("u1"), { startedAt: 1, plannedMinutes: 5 });
  assert.equal(store.getFocusByDay("u1").size, 0);
  store.close();
});
