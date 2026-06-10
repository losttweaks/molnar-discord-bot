import { SlashCommandBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { fmtRelative, maskKey, csvAttachment } from "../lib/format.js";

export const data = new SlashCommandBuilder()
  .setName("activity").setDescription("Logs")
  .addSubcommand((s) => s.setName("auth").setDescription("Auth activity")
    .addStringOption((o) => o.setName("filter").setDescription("filter").addChoices(
      { name: "all", value: "all" }, { name: "success", value: "success" }, { name: "fail", value: "fail" }))
    .addStringOption((o) => o.setName("key").setDescription("key substring"))
    .addStringOption((o) => o.setName("ip").setDescription("ip substring"))
    .addIntegerOption((o) => o.setName("limit").setDescription("limit (max 200)")))
  .addSubcommand((s) => s.setName("audit").setDescription("Admin audit")
    .addStringOption((o) => o.setName("action").setDescription("action substring"))
    .addIntegerOption((o) => o.setName("limit").setDescription("limit (max 200)")));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });
  const limit = Math.min(i.options.getInteger("limit") ?? 25, 200);

  if (sub === "auth") {
    const filter = i.options.getString("filter") ?? "all";
    const key = i.options.getString("key");
    const ip = i.options.getString("ip");
    let q = supabase.from("auth_activity").select("*").order("created_at", { ascending: false }).limit(limit);
    if (filter === "success") q = q.eq("success", true);
    if (filter === "fail") q = q.eq("success", false);
    if (key) q = q.ilike("key", `%${key}%`);
    if (ip) q = q.ilike("ip", `%${ip}%`);
    const { data: rows, error } = await q;
    if (error) throw error;
    if (!rows.length) return i.editReply("None.");
    const top = rows.slice(0, 15).map((r) =>
      `${r.success ? "✅" : "❌"} ${maskKey(r.key ?? "")} · ${r.ip ?? "—"} · ${r.message ?? ""} · ${fmtRelative(r.created_at)}`
    ).join("\n");
    return i.editReply({ content: top, files: rows.length > 15 ? [csvAttachment(rows, "auth.csv")] : [] });
  }

  if (sub === "audit") {
    const action = i.options.getString("action");
    let q = supabase.from("admin_audit_log").select("*").order("created_at", { ascending: false }).limit(limit);
    if (action) q = q.ilike("action", `%${action}%`);
    const { data: rows, error } = await q;
    if (error) throw error;
    if (!rows.length) return i.editReply("None.");
    const top = rows.slice(0, 15).map((r) =>
      `\`${r.action}\` → ${r.target_type ?? "—"}:${r.target_id ?? "—"} · ${fmtRelative(r.created_at)}`
    ).join("\n");
    return i.editReply({ content: top, files: rows.length > 15 ? [csvAttachment(rows, "audit.csv")] : [] });
  }
}
