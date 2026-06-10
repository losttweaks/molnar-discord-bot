import { SlashCommandBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { logAudit } from "../lib/audit.js";

export const data = new SlashCommandBuilder()
  .setName("status").setDescription("System status")
  .addSubcommand((s) => s.setName("current").setDescription("Latest status"))
  .addSubcommand((s) => s.setName("post").setDescription("Post update")
    .addStringOption((o) => o.setName("message").setDescription("message").setRequired(true))
    .addStringOption((o) => o.setName("level").setDescription("level").addChoices(
      { name: "info", value: "info" }, { name: "warn", value: "warn" }, { name: "critical", value: "critical" })));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "current") {
    const { data: rows } = await supabase.from("system_status").select("*").order("created_at", { ascending: false }).limit(5);
    return i.editReply((rows ?? []).map((r) => `[${r.created_at}] ${r.level ?? "info"} — ${r.message ?? ""}`).join("\n") || "—");
  }

  if (sub === "post") {
    const message = i.options.getString("message");
    const level = i.options.getString("level") ?? "info";
    const { data, error } = await supabase.from("system_status").insert({ message, level }).select().single();
    if (error) throw error;
    await logAudit(i.user, "status.post", "status", data.id, { level });
    return i.editReply(`📣 Posted (${level})`);
  }
}
