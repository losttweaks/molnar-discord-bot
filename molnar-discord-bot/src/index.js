import "dotenv/config";
import { Client, GatewayIntentBits } from "discord.js";
import { loadCommands } from "./loadCommands.js";
import { isAdmin } from "./lib/gate.js";

const commands = await loadCommands();
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once("ready", () => console.log(`🤖 ${client.user.tag} online · ${commands.size} commands`));

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const cmd = commands.get(interaction.commandName);
  if (!cmd) return;
  if (interaction.commandName !== "help" && !isAdmin(interaction.user.id)) {
    return interaction.reply({ content: "⛔ Not authorized.", ephemeral: true });
  }
  try {
    await cmd.execute(interaction);
  } catch (err) {
    console.error(`[${interaction.commandName}]`, err);
    const msg = `❌ ${err?.message ?? "Error"}`;
    if (interaction.deferred || interaction.replied) await interaction.editReply(msg).catch(() => {});
    else await interaction.reply({ content: msg, ephemeral: true }).catch(() => {});
  }
});

client.login(process.env.DISCORD_TOKEN);
