import { SlashCommandBuilder } from "discord.js";
import { LIMITS } from "../core/commands.js";

export function buildCommands() {
  const focus = new SlashCommandBuilder()
    .setName("focus")
    .setDescription("Run a focus session")
    .addSubcommand((s) =>
      s
        .setName("start")
        .setDescription("Start a focus session")
        .addIntegerOption((o) =>
          o
            .setName("minutes")
            .setDescription(`Planned length (default ${LIMITS.defaultMinutes})`)
            .setMinValue(LIMITS.minMinutes)
            .setMaxValue(LIMITS.maxMinutes),
        ),
    )
    .addSubcommand((s) => s.setName("stop").setDescription("Stop the session and log the time"))
    .addSubcommand((s) => s.setName("status").setDescription("Show the running session"));

  const streak = new SlashCommandBuilder()
    .setName("streak")
    .setDescription("Your daily focus streak")
    .addSubcommand((s) => s.setName("show").setDescription("Show your streak"))
    .addSubcommand((s) =>
      s
        .setName("delete")
        .setDescription("Delete all your data stored by this bot")
        .addBooleanOption((o) =>
          o.setName("confirm").setDescription("Set to true to confirm the deletion"),
        ),
    );

  const plan = new SlashCommandBuilder()
    .setName("plan")
    .setDescription("Today's study plan")
    .addSubcommand((s) =>
      s
        .setName("add")
        .setDescription("Add an item")
        .addStringOption((o) =>
          o
            .setName("text")
            .setDescription("What you want to do")
            .setRequired(true)
            .setMaxLength(LIMITS.maxPlanTextLength),
        ),
    )
    .addSubcommand((s) => s.setName("list").setDescription("Show today's plan"))
    .addSubcommand((s) =>
      s
        .setName("done")
        .setDescription("Mark an item as done")
        .addIntegerOption((o) =>
          o.setName("number").setDescription("Item number").setRequired(true).setMinValue(1),
        ),
    )
    .addSubcommand((s) => s.setName("clear").setDescription("Clear today's plan"));

  return [focus, streak, plan].map((c) => c.toJSON());
}
