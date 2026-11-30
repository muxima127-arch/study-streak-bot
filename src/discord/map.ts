import { type CommandInput, type CommandName } from "../core/commands.js";

/** The few interaction members we read. discord.js ChatInputCommandInteraction satisfies this. */
export interface InteractionLike {
  commandName: string;
  user: { id: string };
  options: {
    getSubcommand(): string;
    getInteger(name: string): number | null;
    getString(name: string): string | null;
    getBoolean(name: string): boolean | null;
  };
}

const NAMES: readonly string[] = ["focus", "streak", "plan"] satisfies CommandName[];

/** Translate a Discord interaction into the bot's own input type. Returns null for unknown commands. */
export function toCommandInput(i: InteractionLike): CommandInput | null {
  if (!NAMES.includes(i.commandName)) return null;
  const o = i.options;
  return {
    userId: i.user.id,
    command: i.commandName as CommandName,
    sub: o.getSubcommand(),
    options: {
      minutes: o.getInteger("minutes") ?? undefined,
      text: o.getString("text") ?? undefined,
      number: o.getInteger("number") ?? undefined,
      confirm: o.getBoolean("confirm") ?? undefined,
    },
  };
}
