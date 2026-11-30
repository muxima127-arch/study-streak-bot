import { type CommandInput, LIMITS, type Reply } from "./commands.js";
import type { Config } from "./config.js";
import { computeStreak } from "./streak.js";
import type { Store } from "./store.js";
import { dayKey, splitSecondsByDay } from "./time.js";

export interface Deps {
  store: Store;
  config: Config;
  /** Injected clock: epoch ms. Lets tests and the simulator control time. */
  now: () => number;
}

const ok = (text: string, ephemeral = false): Reply => ({ text, ephemeral });
const fail = (text: string): Reply => ({ text, ephemeral: true });

export function fmtDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem}s`;
  return rem === 0 ? `${m}m` : `${m}m ${rem}s`;
}

/** Entry point for every command. Pure with respect to Deps: no Discord, no wall clock. */
export function handleCommand(deps: Deps, input: CommandInput): Reply {
  switch (input.command) {
    case "focus":
      return handleFocus(deps, input);
    case "streak":
      return handleStreak(deps, input);
    case "plan":
      return handlePlan(deps, input);
    default:
      return fail("Unknown command.");
  }
}

function handleFocus(deps: Deps, { userId, sub, options }: CommandInput): Reply {
  const { store, now } = deps;
  const active = store.getActiveSession(userId);
  const t = now();

  if (sub === "start") {
    const minutes = options.minutes ?? LIMITS.defaultMinutes;
    if (!Number.isInteger(minutes) || minutes < LIMITS.minMinutes || minutes > LIMITS.maxMinutes) {
      return fail(`Minutes must be a whole number from ${LIMITS.minMinutes} to ${LIMITS.maxMinutes}.`);
    }
    if (active) {
      const left = active.plannedMinutes * 60 - (t - active.startedAt) / 1000;
      return fail(
        left > 0
          ? `You already have a focus session running (${fmtDuration(left)} left). Use /focus stop to end it.`
          : "You already have a focus session whose time is up. Use /focus stop to log it.",
      );
    }
    store.startSession(userId, { startedAt: t, plannedMinutes: minutes });
    return ok(`Focus started: ${minutes} min. Use /focus stop when you are done.`);
  }

  if (sub === "stop") {
    if (!active) return fail("No focus session is running. Use /focus start.");
    return ok(finish(deps, userId, active.startedAt, active.plannedMinutes, t));
  }

  if (sub === "status") {
    if (!active) return ok("No focus session is running.", true);
    const elapsed = (t - active.startedAt) / 1000;
    const left = active.plannedMinutes * 60 - elapsed;
    return ok(
      left > 0
        ? `Focusing for ${fmtDuration(elapsed)}, ${fmtDuration(left)} left of ${active.plannedMinutes}m.`
        : `Time is up (${active.plannedMinutes}m planned). Use /focus stop to log it.`,
      true,
    );
  }

  return fail("Unknown /focus subcommand. Use start, stop or status.");
}

function finish(
  { store, config }: Deps,
  userId: string,
  startedAt: number,
  plannedMinutes: number,
  now: number,
): string {
  // Time past the planned length is not credited: forgetting to stop must not inflate a streak.
  const end = Math.min(now, startedAt + plannedMinutes * 60_000);
  const credits = splitSecondsByDay(startedAt, end, config.timezone);
  store.finishSession(userId, credits);

  const credited = [...credits.values()].reduce((a, b) => a + b, 0);
  const today = dayKey(now, config.timezone);
  const todayTotal = store.getFocusByDay(userId).get(today) ?? 0;
  const capped = now > end ? " Time past your planned length was not counted." : "";
  return `Focus logged: ${fmtDuration(credited)}.${capped} Today: ${fmtDuration(todayTotal)} of ${config.dailyGoalMinutes}m goal.`;
}

function handleStreak({ store, config, now }: Deps, { userId, sub, options }: CommandInput): Reply {
  if (sub === "show") {
    const today = dayKey(now(), config.timezone);
    const r = computeStreak(store.getFocusByDay(userId), today, config.dailyGoalMinutes * 60);
    const lines = [
      `Streak: ${r.current} day${r.current === 1 ? "" : "s"} (best: ${r.longest}).`,
      `Today: ${fmtDuration(r.todaySeconds)} of ${config.dailyGoalMinutes}m goal.`,
    ];
    if (r.atRisk) lines.push(`At risk: focus ${fmtDuration(r.goalSeconds - r.todaySeconds)} more before midnight (${config.timezone}) to keep it.`);
    return ok(lines.join("\n"));
  }

  if (sub === "delete") {
    if (options.confirm !== true) {
      return fail(
        "This permanently deletes your focus history, running session and plans. Run /streak delete with confirm set to true to proceed.",
      );
    }
    const n = store.deleteUser(userId);
    return ok(
      `Deleted: ${n.focusDays} focus day(s), ${n.activeSessions} running session(s), ${n.planItems} plan item(s). Nothing about you is stored anymore.`,
      true,
    );
  }

  return fail("Unknown /streak subcommand. Use show or delete.");
}

function handlePlan({ store, config, now }: Deps, { userId, sub, options }: CommandInput): Reply {
  const today = dayKey(now(), config.timezone);

  if (sub === "add") {
    const text = (options.text ?? "").trim().replace(/\s+/g, " ");
    if (!text) return fail("Give the plan item some text.");
    if (text.length > LIMITS.maxPlanTextLength) {
      return fail(`Keep plan items under ${LIMITS.maxPlanTextLength} characters.`);
    }
    if (store.listPlan(userId, today).length >= LIMITS.maxPlanItems) {
      return fail(`Plan is full (${LIMITS.maxPlanItems} items). Mark some done or use /plan clear.`);
    }
    store.addPlanItem(userId, today, text);
    return ok(`Added. ${renderPlan(store.listPlan(userId, today))}`, true);
  }

  if (sub === "list") return ok(renderPlan(store.listPlan(userId, today)), true);

  if (sub === "done") {
    const n = options.number;
    if (n === undefined || !Number.isInteger(n) || n < 1) return fail("Give the item number, starting at 1.");
    const item = store.setPlanItemDone(userId, today, n);
    if (!item) return fail(`There is no item ${n} in today's plan.`);
    return ok(`Done: ${item.text}\n${renderPlan(store.listPlan(userId, today))}`, true);
  }

  if (sub === "clear") {
    const removed = store.clearPlan(userId, today);
    return ok(`Cleared ${removed} item(s) from today's plan.`, true);
  }

  return fail("Unknown /plan subcommand. Use add, list, done or clear.");
}

function renderPlan(items: { text: string; done: boolean }[]): string {
  if (items.length === 0) return "Today's plan is empty. Use /plan add.";
  const doneCount = items.filter((i) => i.done).length;
  const lines = items.map((it, i) => `${i + 1}. [${it.done ? "x" : " "}] ${it.text}`);
  return `Today's plan (${doneCount}/${items.length} done):\n${lines.join("\n")}`;
}
