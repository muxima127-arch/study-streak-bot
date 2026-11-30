import type { DayKey } from "./time.js";

export interface ActiveSession {
  startedAt: number; // epoch ms
  plannedMinutes: number;
}

export interface PlanItem {
  id: number;
  text: string;
  done: boolean;
}

export interface DeletedCounts {
  activeSessions: number;
  focusDays: number;
  planItems: number;
}

/** Storage port. The bot logic only depends on this, never on SQLite directly. */
export interface Store {
  getActiveSession(userId: string): ActiveSession | null;
  startSession(userId: string, session: ActiveSession): void;
  /** Atomically drop the active session and add the given seconds per day. */
  finishSession(userId: string, creditsByDay: ReadonlyMap<DayKey, number>): void;
  getFocusByDay(userId: string): Map<DayKey, number>;

  addPlanItem(userId: string, day: DayKey, text: string): PlanItem;
  listPlan(userId: string, day: DayKey): PlanItem[];
  /** nth is 1-based position in the day's list. Returns the item or null if out of range. */
  setPlanItemDone(userId: string, day: DayKey, nth: number): PlanItem | null;
  clearPlan(userId: string, day: DayKey): number;

  /** Remove every row that belongs to the user. */
  deleteUser(userId: string): DeletedCounts;
  close(): void;
}
