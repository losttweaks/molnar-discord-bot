import { SlashCommandBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { logAudit } from "../lib/audit.js";
import { fmtRelative } from "../lib/format.js";

export const data = new SlashCommandBuilder()
  .setName("version").setDescription("App versions")
  .addSubcommand((s) => s.setName("list").setDescription("List versions"))
  .addSubcommand((s) => s.setName("create").setDescription("Create new version")
    .addStringOption((o) => o.setName("version").setDescription("e.g. 1.2.3").setRequired(true))
    .addStringOption((o) => o.setName("download_url").setDescription("URL").setRequired(true))
    .addStringOption((o) => o.setName("changelog").setDescription("changelog"))
    .addBooleanOption((o) => o.setName("set_latest").setDescription("Set as latest")))
  .addSubcommand((s) => s.setName("set-latest").setDescription("Mark as latest")
    .addIntegerOption((o) => o.setName("id").setDescription("row id").setRequired(true)))
  .addSubcommand((s) => s.setName("delete").setDescription("Delete version")
    .addIntegerOption((o) => o.setName("id").setDescription("row id").setRequired(true))
    .addBooleanOption((o) => o.setName("confirm").setDescription("confirm").setRequired(true)));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "list") {
    const { data: rows, error } = await supabase.from("app_versions").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return i.editReply(rows.map((r) =>
      `\`${r.id}\` **${r.version}**${r.is_latest ? " ⭐" : ""} · ${fmtRelative(r.created_at)}\n${r.download_url}`
    ).join("\n\n") || "No versions.");
  }

  if (sub === "create") {
    const version = i.options.getString("version");
    const download_url = i.options.getString("download_url");
    const changelog = i.options.getString("changelog") ?? null;
    const is_latest = i.options.getBoolean("set_latest") ?? false;
    const { data, error } = await supabase.from("app_versions")
      .insert({ version, download_url, changelog, is_latest }).select().single();
    if (error) throw error;
    await logAudit(i.user, "version.create", "version", data.id, { version, is_latest });
    return i.editReply(`✅ Created v${version} (id ${data.id})`);
  }

  if (sub === "set-latest") {
    const id = i.options.getInteger("id");
    const { error } = await supabase.from("app_versions").update({ is_latest: true }).eq("id", id);
    if (error) throw error;
    await logAudit(i.user, "version.set_latest", "version", id);
    return i.editReply(`⭐ ${id} is now latest`);
  }

  if (sub === "delete") {
    if (!i.options.getBoolean("confirm")) return i.editReply("Set `confirm:true`.");
    const id = i.options.getInteger("id");
    const { error } = await supabase.from("app_versions").delete().eq("id", id);
    if (error) throw error;
    await logAudit(i.user, "version.delete", "version", id);
    return i.editReply(`🗑️ Deleted ${id}`);
  }
}
