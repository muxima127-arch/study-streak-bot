import { Client, Events, GatewayIntentBits, MessageFlags } from "discord.js";
import { loadConfig } from "../core/config.js";
import { handleCommand } from "../core/handler.js";
import { SqliteStore } from "../core/sqlite-store.js";
import { toCommandInput } from "./map.js";

try {
  process.loadEnvFile();
} catch {
  // no .env file: rely on the real environment
}

const token = process.env.DISCORD_TOKEN;
if (!token) {
  console.error("Set DISCORD_TOKEN (see .env.example). To try the logic without Discord: npm run simulate");
  process.exit(1);
}

const config = loadConfig(process.env);
const store = new SqliteStore(config.dbPath);
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, (c) => {
  console.log(`Ready as ${c.user.tag}. Day boundary timezone: ${config.timezone}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const input = toCommandInput(interaction);
  if (!input) return;
  try {
    const reply = handleCommand({ store, config, now: Date.now }, input);
    await interaction.reply({
      content: reply.text,
      flags: reply.ephemeral ? MessageFlags.Ephemeral : undefined,
    });
  } catch (err) {
    console.error(err);
    await interaction.reply({ content: "Something went wrong.", flags: MessageFlags.Ephemeral });
  }
});

const shutdown = () => {
  void client.destroy();
  store.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await client.login(token);
