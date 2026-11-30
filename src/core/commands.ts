/** Command definitions as plain data, shared by the Discord registration and the simulator. */

export type CommandName = "focus" | "streak" | "plan";

export interface CommandOptions {
  minutes?: number;
  text?: string;
  number?: number;
  confirm?: boolean;
}

export interface CommandInput {
  userId: string;
  command: CommandName;
  sub: string;
  options: CommandOptions;
}

export interface Reply {
  text: string;
  /** Private reply (only the caller sees it). Used for anything about personal data. */
  ephemeral: boolean;
}

export const LIMITS = {
  minMinutes: 1,
  maxMinutes: 180,
  defaultMinutes: 25,
  maxPlanItems: 20,
  maxPlanTextLength: 100,
} as const;
