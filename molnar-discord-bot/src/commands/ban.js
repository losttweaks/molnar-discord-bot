import { SlashCommandBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { logAudit } from "../lib/audit.js";
import { fmtRelative, csvAttachment } from "../lib/format.js";

const TYPES = ["user", "key", "hwid", "ip"];

export const data = new SlashCommandBuilder()
  .setName("ban").setDescription("Bans")
  .addSubcommand((s) => s.setName("list").setDescription("List bans")
    .addStringOption((o) => o.setName("type").setDescription("Filter").addChoices(...TYPES.map((t) => ({ name: t, value: t })))))
  .addSubcommand((s) => s.setName("add").setDescription("Add ban")
    .addStringOption((o) => o.setName("type").setDescription("type").setRequired(true).addChoices(...TYPES.map((t) => ({ name: t, value: t }))))
    .addStringOption((o) => o.setName("value").setDescription("value").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("reason"))
    .addIntegerOption((o) => o.setName("expires_in_days").setDescription("expiry")))
  .addSubcommand((s) => s.setName("remove").setDescription("Remove ban")
    .addStringOption((o) => o.setName("id").setDescription("ban id").setRequired(true))
    .addBooleanOption((o) => o.setName("confirm").setDescription("confirm").setRequired(true)));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "list") {
    const type = i.options.getString("type");
    let q = supabase.from("bans").select("*").order("created_at", { ascending: false }).limit(500);
    if (type) q = q.eq("type", type);
    const { data: rows, error } = await q;
    if (error) throw error;
    if (!rows.length) return i.editReply("No bans.");
    const top = rows.slice(0, 15).map((r) =>
      `\`${r.id.slice(0, 8)}\` [${r.type}] \`${r.value}\` — ${r.reason ?? ""} · ${fmtRelative(r.created_at)}`
    ).join("\n");
    return i.editReply({
      content: `**${rows.length} bans**\n${top}`,
      files: rows.length > 15 ? [csvAttachment(rows, "bans.csv")] : [],
    });
  }

  if (sub === "add") {
    const type = i.options.getString("type");
    const value = i.options.getString("value");
    const reason = i.options.getString("reason");
    const days = i.options.getInteger("expires_in_days");
    const expires_at = days ? new Date(Date.now() + days * 86400_000).toISOString() : null;
    const { data, error } = await supabase.from("bans").insert({ type, value, reason, expires_at }).select().single();
    if (error) throw error;
    await logAudit(i.user, "ban.add", type, value, { reason, expires_at });
    return i.editReply(`🔨 Banned [${type}] \`${value}\` (id \`${data.id}\`)`);
  }

  if (sub === "remove") {
    if (!i.options.getBoolean("confirm")) return i.editReply("Set `confirm:true`.");
    const id = i.options.getString("id");
    const { error } = await supabase.from("bans").delete().eq("id", id);
    if (error) throw error;
    await logAudit(i.user, "ban.remove", "ban", id);
    return i.editReply(`✅ Removed ban \`${id}\``);
  }
}
