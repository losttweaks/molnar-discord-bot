import { SlashCommandBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { logAudit } from "../lib/audit.js";
import { fmtRelative, maskKey, csvAttachment } from "../lib/format.js";

export const data = new SlashCommandBuilder()
  .setName("session").setDescription("Active sessions")
  .addSubcommand((s) => s.setName("list").setDescription("List live sessions")
    .addStringOption((o) => o.setName("search").setDescription("license/hwid/ip substring"))
    .addBooleanOption((o) => o.setName("stale_only").setDescription("Only stale (>2m)")))
  .addSubcommand((s) => s.setName("kill").setDescription("Kill a session")
    .addStringOption((o) => o.setName("session_id").setDescription("session_id").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("reason").setRequired(true))
    .addBooleanOption((o) => o.setName("confirm").setDescription("confirm").setRequired(true)))
  .addSubcommand((s) => s.setName("killall").setDescription("Kill all sessions for a key")
    .addStringOption((o) => o.setName("key").setDescription("license key").setRequired(true))
    .addBooleanOption((o) => o.setName("confirm").setDescription("confirm").setRequired(true)));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "list") {
    const search = i.options.getString("search");
    const stale = i.options.getBoolean("stale_only");
    let q = supabase.from("active_sessions").select("*").eq("killed", false)
      .order("last_heartbeat_at", { ascending: false }).limit(500);
    if (search) q = q.or(`license_key.ilike.%${search}%,hwid.ilike.%${search}%,ip.ilike.%${search}%`);
    const { data: rows, error } = await q;
    if (error) throw error;
    let list = rows;
    if (stale) list = list.filter((r) => Date.now() - new Date(r.last_heartbeat_at).getTime() > 120_000);
    if (!list.length) return i.editReply("No sessions.");
    const top = list.slice(0, 10).map((r) =>
      `\`${r.session_id.slice(0, 8)}\` · ${maskKey(r.license_key)} · ${r.ip ?? "—"} · ❤️ ${fmtRelative(r.last_heartbeat_at)}`
    ).join("\n");
    return i.editReply({
      content: `**${list.length} sessions**\n${top}`,
      files: list.length > 10 ? [csvAttachment(list, "sessions.csv")] : [],
    });
  }

  if (sub === "kill") {
    if (!i.options.getBoolean("confirm")) return i.editReply("Set `confirm:true`.");
    const sid = i.options.getString("session_id");
    const reason = i.options.getString("reason");
    const { error } = await supabase.from("active_sessions").update({
      killed: true, killed_reason: reason, killed_at: new Date().toISOString(),
    }).eq("session_id", sid);
    if (error) throw error;
    await logAudit(i.user, "session.kill", "session", sid, { reason });
    return i.editReply(`💀 Killed ${sid}`);
  }

  if (sub === "killall") {
    if (!i.options.getBoolean("confirm")) return i.editReply("Set `confirm:true`.");
    const key = i.options.getString("key");
    const { data, error } = await supabase.from("active_sessions").update({
      killed: true, killed_reason: "killall", killed_at: new Date().toISOString(),
    }).eq("license_key", key).eq("killed", false).select("session_id");
    if (error) throw error;
    await logAudit(i.user, "session.killall", "license", key, { count: data.length });
    return i.editReply(`💀 Killed ${data.length} sessions for \`${maskKey(key)}\``);
  }
}
