import assert from "node:assert/strict";
import { test } from "node:test";
import type { CommandInput, CommandName, CommandOptions } from "../src/core/commands.js";
import { type Config } from "../src/core/config.js";
import { handleCommand } from "../src/core/handler.js";
import { SqliteStore } from "../src/core/sqlite-store.js";

function setup(overrides: Partial<Config> = {}) {
  const config: Config = { timezone: "UTC", dailyGoalMinutes: 25, dbPath: ":memory:", ...overrides };
  const store = new SqliteStore(":memory:");
  let clock = Date.parse("2026-03-02T09:00:00Z");
  const run = (userId: string, command: CommandName, sub: string, options: CommandOptions = {}) => {
    const input: CommandInput = { userId, command, sub, options };
    return handleCommand({ store, config, now: () => clock }, input);
  };
  return {
    store,
    run,
    at: (iso: string) => {
      clock = Date.parse(iso);
    },
    advanceMin: (m: number) => {
      clock += m * 60_000;
    },
  };
}

test("focus: start, stop and the streak updates (success path)", () => {
  const s = setup();
  assert.match(s.run("u1", "focus", "start", { minutes: 25 }).text, /Focus started: 25 min/);
  s.advanceMin(25);
  assert.match(s.run("u1", "focus", "stop").text, /Focus logged: 25m\. Today: 25m of 25m goal/);
  assert.match(s.run("u1", "streak", "show").text, /Streak: 1 day \(best: 1\)/);
});

test("focus: stopping early credits only the elapsed time, which can miss the goal", () => {
  const s = setup();
  s.run("u1", "focus", "start", { minutes: 25 });
  s.advanceMin(10);
  assert.match(s.run("u1", "focus", "stop").text, /Focus logged: 10m/);
  const show = s.run("u1", "streak", "show").text;
  assert.match(show, /Streak: 0 days/);
  assert.match(show, /Today: 10m of 25m goal/);
});

test("focus: forgetting to stop does not inflate the log (capped at planned length)", () => {
  const s = setup();
  s.run("u1", "focus", "start", { minutes: 20 });
  s.advanceMin(600);
  const r = s.run("u1", "focus", "stop");
  assert.match(r.text, /Focus logged: 20m\./);
  assert.match(r.text, /not counted/);
});

test("focus: failure cases are private errors and change nothing", () => {
  const s = setup();
  const noSession = s.run("u1", "focus", "stop");
  assert.equal(noSession.ephemeral, true);
  assert.match(noSession.text, /No focus session/);

  assert.match(s.run("u1", "focus", "start", { minutes: 0 }).text, /from 1 to 180/);
  assert.match(s.run("u1", "focus", "start", { minutes: 181 }).text, /from 1 to 180/);
  assert.match(s.run("u1", "focus", "start", { minutes: 2.5 }).text, /whole number/);
  assert.equal(s.store.getActiveSession("u1"), null);

  s.run("u1", "focus", "start", { minutes: 30 });
  const twice = s.run("u1", "focus", "start", { minutes: 5 });
  assert.match(twice.text, /already have a focus session/);
  assert.equal(s.store.getActiveSession("u1")?.plannedMinutes, 30);
});

test("focus: a session crossing midnight splits across two days in the configured timezone", () => {
  const s = setup();
  s.at("2026-03-04T23:50:00Z");
  s.run("u1", "focus", "start", { minutes: 30 });
  s.advanceMin(30);
  s.run("u1", "focus", "stop");
  const byDay = s.store.getFocusByDay("u1");
  assert.equal(byDay.get("2026-03-04"), 600);
  assert.equal(byDay.get("2026-03-05"), 1200);
});

test("timezone changes which day a session belongs to", () => {
  const s = setup({ timezone: "America/Los_Angeles" });
  s.at("2026-03-05T03:00:00Z"); // still 4 March in Los Angeles
  s.run("u1", "focus", "start", { minutes: 25 });
  s.advanceMin(25);
  s.run("u1", "focus", "stop");
  assert.deepEqual([...s.store.getFocusByDay("u1").keys()], ["2026-03-04"]);
});

test("focus status reports remaining time and time-up", () => {
  const s = setup();
  assert.match(s.run("u1", "focus", "status").text, /No focus session/);
  s.run("u1", "focus", "start", { minutes: 10 });
  s.advanceMin(4);
  assert.match(s.run("u1", "focus", "status").text, /Focusing for 4m, 6m left of 10m/);
  s.advanceMin(20);
  assert.match(s.run("u1", "focus", "status").text, /Time is up/);
});

test("users are isolated from each other", () => {
  const s = setup();
  s.run("u1", "focus", "start", { minutes: 25 });
  s.advanceMin(25);
  s.run("u1", "focus", "stop");
  s.run("u1", "plan", "add", { text: "mine" });
  assert.match(s.run("u2", "streak", "show").text, /Streak: 0 days/);
  assert.match(s.run("u2", "plan", "list").text, /empty/);
});

test("plan: add, list, done, clear", () => {
  const s = setup();
  s.run("u1", "plan", "add", { text: "  read   chapter 1 " });
  s.run("u1", "plan", "add", { text: "flashcards" });
  assert.match(s.run("u1", "plan", "list").text, /\(0\/2 done\):\n1\. \[ \] read chapter 1\n2\. \[ \] flashcards/);
  assert.match(s.run("u1", "plan", "done", { number: 2 }).text, /Done: flashcards[\s\S]*\(1\/2 done\)/);
  assert.match(s.run("u1", "plan", "clear").text, /Cleared 2 item/);
  assert.match(s.run("u1", "plan", "list").text, /empty/);
});

test("plan: validation errors and the plan is per day", () => {
  const s = setup();
  assert.match(s.run("u1", "plan", "add", { text: "   " }).text, /some text/);
  assert.match(s.run("u1", "plan", "add", { text: "x".repeat(101) }).text, /under 100/);
  assert.match(s.run("u1", "plan", "done", { number: 1 }).text, /no item 1/);
  assert.match(s.run("u1", "plan", "done", {}).text, /item number/);
  for (let i = 0; i < 20; i++) s.run("u1", "plan", "add", { text: `item ${i}` });
  assert.match(s.run("u1", "plan", "add", { text: "one more" }).text, /Plan is full/);
  s.at("2026-03-03T09:00:00Z");
  assert.match(s.run("u1", "plan", "list").text, /empty/);
});

test("delete: without confirm nothing is removed", () => {
  const s = setup();
  s.run("u1", "plan", "add", { text: "keep me" });
  const r = s.run("u1", "streak", "delete");
  assert.equal(r.ephemeral, true);
  assert.match(r.text, /confirm/);
  assert.equal(s.store.listPlan("u1", "2026-03-02").length, 1);
  assert.equal(s.run("u1", "streak", "delete", { confirm: false }).text.includes("Deleted"), false);
});

test("delete: with confirm removes all of the user's rows and nobody else's", () => {
  const s = setup();
  for (const u of ["u1", "u2"]) {
    s.run(u, "focus", "start", { minutes: 25 });
    s.advanceMin(25);
    s.run(u, "focus", "stop");
    s.run(u, "plan", "add", { text: "task" });
    s.run(u, "focus", "start", { minutes: 5 });
  }
  const r = s.run("u1", "streak", "delete", { confirm: true });
  assert.equal(r.ephemeral, true);
  assert.match(r.text, /Deleted: 1 focus day\(s\), 1 running session\(s\), 1 plan item\(s\)/);
  assert.equal(s.store.getActiveSession("u1"), null);
  assert.equal(s.store.getFocusByDay("u1").size, 0);
  assert.equal(s.store.listPlan("u1", "2026-03-02").length, 0);
  assert.equal(s.store.getFocusByDay("u2").size, 1);
  assert.equal(s.store.listPlan("u2", "2026-03-02").length, 1);
  assert.match(s.run("u1", "streak", "delete", { confirm: true }).text, /Deleted: 0 focus/);
});

test("unknown subcommands get a private help message", () => {
  const s = setup();
  for (const c of ["focus", "streak", "plan"] as const) {
    const r = s.run("u1", c, "nope");
    assert.equal(r.ephemeral, true);
    assert.match(r.text, /Unknown/);
  }
});
