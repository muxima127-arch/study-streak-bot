import { REST, Routes } from "discord.js";
import { buildCommands } from "./definitions.js";

try {
  process.loadEnvFile();
} catch {
  // no .env file: rely on the real environment
}

const { DISCORD_TOKEN, DISCORD_APP_ID, DISCORD_GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !DISCORD_APP_ID) {
  console.error("Set DISCORD_TOKEN and DISCORD_APP_ID (see .env.example).");
  process.exit(1);
}

const rest = new REST().setToken(DISCORD_TOKEN);
const route = DISCORD_GUILD_ID
  ? Routes.applicationGuildCommands(DISCORD_APP_ID, DISCORD_GUILD_ID)
  : Routes.applicationCommands(DISCORD_APP_ID);
await rest.put(route, { body: buildCommands() });
console.log(`Registered ${buildCommands().length} commands ${DISCORD_GUILD_ID ? "in the guild" : "globally"}.`);
