import { SlashCommandBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { logAudit } from "../lib/audit.js";
import { fmtRelative } from "../lib/format.js";

export const data = new SlashCommandBuilder()
  .setName("hwid").setDescription("HWID reset requests")
  .addSubcommand((s) => s.setName("pending").setDescription("List pending"))
  .addSubcommand((s) => s.setName("approve").setDescription("Approve")
    .addStringOption((o) => o.setName("id").setDescription("request id").setRequired(true)))
  .addSubcommand((s) => s.setName("deny").setDescription("Deny")
    .addStringOption((o) => o.setName("id").setDescription("request id").setRequired(true))
    .addStringOption((o) => o.setName("reason").setDescription("reason")));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "pending") {
    const { data: rows, error } = await supabase.from("hwid_reset_requests")
      .select("*").eq("status", "pending").order("created_at", { ascending: false }).limit(50);
    if (error) throw error;
    if (!rows.length) return i.editReply("No pending requests.");
    return i.editReply(rows.map((r) =>
      `\`${r.id.slice(0, 8)}\` user \`${r.user_id.slice(0, 8)}\` — ${r.reason ?? ""} · ${fmtRelative(r.created_at)}`
    ).join("\n"));
  }

  if (sub === "approve") {
    const id = i.options.getString("id");
    const { data: req, error: re } = await supabase.from("hwid_reset_requests").select("*").eq("id", id).maybeSingle();
    if (re) throw re;
    if (!req) return i.editReply("Not found.");
    // Clear hwid on any license redeemed by this user
    const { data: reds } = await supabase.from("key_redemptions").select("license_key").eq("user_id", req.user_id);
    const keys = (reds ?? []).map((r) => r.license_key);
    if (keys.length) {
      await supabase.from("licenses").update({
        hwid: null, last_hwid_reset_at: new Date().toISOString(),
      }).in("key", keys);
    }
    await supabase.from("hwid_reset_requests").update({
      status: "approved", reviewed_at: new Date().toISOString(),
    }).eq("id", id);
    await logAudit(i.user, "hwid.approve", "request", id, { keys });
    return i.editReply(`✅ Approved (cleared ${keys.length} HWIDs)`);
  }

  if (sub === "deny") {
    const id = i.options.getString("id");
    const reason = i.options.getString("reason") ?? null;
    const { error } = await supabase.from("hwid_reset_requests").update({
      status: "denied", reviewed_at: new Date().toISOString(),
    }).eq("id", id);
    if (error) throw error;
    await logAudit(i.user, "hwid.deny", "request", id, { reason });
    return i.editReply(`❌ Denied`);
  }
}
