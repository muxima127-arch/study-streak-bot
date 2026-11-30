import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { type CommandInput, type CommandName, type CommandOptions } from "./core/commands.js";
import { loadConfig } from "./core/config.js";
import { handleCommand } from "./core/handler.js";
import { SqliteStore } from "./core/sqlite-store.js";

export interface SimEvent {
  /** ISO timestamp with offset, e.g. 2026-03-02T09:00:00Z */
  at: string;
  user: string;
  command: CommandName;
  sub: string;
  options?: CommandOptions;
}

export interface SimScenario {
  timezone: string;
  dailyGoalMinutes: number;
  events: SimEvent[];
}

/** Replays events against an in-memory database with a fake clock. Returns printable lines. */
export function runScenario(scenario: SimScenario): string[] {
  const config = loadConfig({
    STREAK_TZ: scenario.timezone,
    DAILY_GOAL_MINUTES: String(scenario.dailyGoalMinutes),
  });
  const store = new SqliteStore(":memory:");
  let clock = 0;
  const out: string[] = [];
  try {
    for (const ev of scenario.events) {
      clock = Date.parse(ev.at);
      if (Number.isNaN(clock)) throw new Error(`Bad timestamp: ${ev.at}`);
      const input: CommandInput = { userId: ev.user, command: ev.command, sub: ev.sub, options: ev.options ?? {} };
      const reply = handleCommand({ store, config, now: () => clock }, input);
      const args = Object.entries(ev.options ?? {}).map(([k, v]) => `${k}:${v}`).join(" ");
      out.push(`[${ev.at}] ${ev.user} /${ev.command} ${ev.sub}${args ? " " + args : ""}`);
      for (const line of reply.text.split("\n")) out.push(`    ${line}`);
    }
  } finally {
    store.close();
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const path = process.argv[2] ?? fileURLToPath(new URL("../data/sample-events.json", import.meta.url));
  const scenario = JSON.parse(readFileSync(path, "utf8")) as SimScenario;
  console.log(`Timezone: ${scenario.timezone}, daily goal: ${scenario.dailyGoalMinutes}m, events: ${scenario.events.length}\n`);
  console.log(runScenario(scenario).join("\n"));
}
