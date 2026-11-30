import { DatabaseSync } from "node:sqlite";
import type { ActiveSession, DeletedCounts, PlanItem, Store } from "./store.js";
import type { DayKey } from "./time.js";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS active_sessions (
  user_id TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL,
  planned_minutes INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS focus_days (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  seconds INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE TABLE IF NOT EXISTS plan_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,
  text TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS plan_items_user_day ON plan_items (user_id, day);
`;

/** SQLite via the node:sqlite module that ships with Node (no native build step). */
export class SqliteStore implements Store {
  private db: DatabaseSync;

  /** path may be ":memory:" for tests and simulations. */
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.db.exec(SCHEMA);
  }

  private tx<T>(fn: () => T): T {
    this.db.exec("BEGIN");
    try {
      const out = fn();
      this.db.exec("COMMIT");
      return out;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  getActiveSession(userId: string): ActiveSession | null {
    const row = this.db
      .prepare("SELECT started_at, planned_minutes FROM active_sessions WHERE user_id = ?")
      .get(userId) as { started_at: number; planned_minutes: number } | undefined;
    return row ? { startedAt: row.started_at, plannedMinutes: row.planned_minutes } : null;
  }

  startSession(userId: string, s: ActiveSession): void {
    this.db
      .prepare(
        "INSERT INTO active_sessions (user_id, started_at, planned_minutes) VALUES (?, ?, ?)",
      )
      .run(userId, s.startedAt, s.plannedMinutes);
  }

  finishSession(userId: string, creditsByDay: ReadonlyMap<DayKey, number>): void {
    this.tx(() => {
      this.db.prepare("DELETE FROM active_sessions WHERE user_id = ?").run(userId);
      const up = this.db.prepare(
        `INSERT INTO focus_days (user_id, day, seconds) VALUES (?, ?, ?)
         ON CONFLICT (user_id, day) DO UPDATE SET seconds = seconds + excluded.seconds`,
      );
      for (const [day, seconds] of creditsByDay) up.run(userId, day, seconds);
    });
  }

  getFocusByDay(userId: string): Map<DayKey, number> {
    const rows = this.db
      .prepare("SELECT day, seconds FROM focus_days WHERE user_id = ?")
      .all(userId) as { day: string; seconds: number }[];
    return new Map(rows.map((r) => [r.day, r.seconds]));
  }

  addPlanItem(userId: string, day: DayKey, text: string): PlanItem {
    const r = this.db
      .prepare("INSERT INTO plan_items (user_id, day, text) VALUES (?, ?, ?)")
      .run(userId, day, text);
    return { id: Number(r.lastInsertRowid), text, done: false };
  }

  listPlan(userId: string, day: DayKey): PlanItem[] {
    const rows = this.db
      .prepare("SELECT id, text, done FROM plan_items WHERE user_id = ? AND day = ? ORDER BY id")
      .all(userId, day) as { id: number; text: string; done: number }[];
    return rows.map((r) => ({ id: r.id, text: r.text, done: r.done === 1 }));
  }

  setPlanItemDone(userId: string, day: DayKey, nth: number): PlanItem | null {
    const item = this.listPlan(userId, day)[nth - 1];
    if (!item) return null;
    this.db.prepare("UPDATE plan_items SET done = 1 WHERE id = ? AND user_id = ?").run(item.id, userId);
    return { ...item, done: true };
  }

  clearPlan(userId: string, day: DayKey): number {
    const r = this.db
      .prepare("DELETE FROM plan_items WHERE user_id = ? AND day = ?")
      .run(userId, day);
    return Number(r.changes);
  }

  deleteUser(userId: string): DeletedCounts {
    return this.tx(() => {
      const del = (table: string) =>
        Number(this.db.prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(userId).changes);
      return {
        activeSessions: del("active_sessions"),
        focusDays: del("focus_days"),
        planItems: del("plan_items"),
      };
    });
  }

  close(): void {
    this.db.close();
  }
}
