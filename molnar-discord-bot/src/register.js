import "dotenv/config";
import { REST, Routes } from "discord.js";
import { loadCommands } from "./loadCommands.js";

const cmds = await loadCommands();
const body = [...cmds.values()].map((c) => c.data.toJSON());
const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

console.log(`Registering ${body.length} commands to guild ${process.env.GUILD_ID}…`);
await rest.put(
  Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, process.env.GUILD_ID),
  { body }
);
console.log("✅ Done.");
