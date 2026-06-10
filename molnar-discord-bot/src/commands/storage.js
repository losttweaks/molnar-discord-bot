import { SlashCommandBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { logAudit } from "../lib/audit.js";
import { fmtRelative } from "../lib/format.js";

export const data = new SlashCommandBuilder()
  .setName("storage").setDescription("Managed download links")
  .addSubcommand((s) => s.setName("list").setDescription("List links"))
  .addSubcommand((s) => s.setName("create").setDescription("Create link")
    .addStringOption((o) => o.setName("label").setDescription("label").setRequired(true))
    .addStringOption((o) => o.setName("bucket").setDescription("bucket").setRequired(true))
    .addStringOption((o) => o.setName("path").setDescription("object path").setRequired(true))
    .addStringOption((o) => o.setName("filename").setDescription("download filename"))
    .addStringOption((o) => o.setName("description").setDescription("description")))
  .addSubcommand((s) => s.setName("toggle").setDescription("Toggle active")
    .addStringOption((o) => o.setName("id").setDescription("link id").setRequired(true)))
  .addSubcommand((s) => s.setName("delete").setDescription("Delete link")
    .addStringOption((o) => o.setName("id").setDescription("link id").setRequired(true))
    .addBooleanOption((o) => o.setName("confirm").setDescription("confirm").setRequired(true)))
  .addSubcommand((s) => s.setName("link").setDescription("Get the permanent download URL")
    .addStringOption((o) => o.setName("id").setDescription("link id").setRequired(true)));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "list") {
    const { data: rows, error } = await supabase.from("managed_links").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return i.editReply(rows.map((r) =>
      `\`${r.id.slice(0, 8)}\` **${r.label}** ${r.is_active ? "✅" : "⏸️"} — ${r.bucket}/${r.object_path} · ${fmtRelative(r.created_at)}`
    ).join("\n") || "No links.");
  }

  if (sub === "create") {
    const row = {
      label: i.options.getString("label"),
      bucket: i.options.getString("bucket"),
      object_path: i.options.getString("path"),
      download_filename: i.options.getString("filename"),
      description: i.options.getString("description"),
      is_active: true, signed_ttl_seconds: 3600,
    };
    const { data, error } = await supabase.from("managed_links").insert(row).select().single();
    if (error) throw error;
    await logAudit(i.user, "storage.create", "link", data.id, row);
    return i.editReply(`✅ Created \`${data.id}\``);
  }

  if (sub === "toggle") {
    const id = i.options.getString("id");
    const { data: cur } = await supabase.from("managed_links").select("is_active").eq("id", id).maybeSingle();
    if (!cur) return i.editReply("Not found.");
    const { error } = await supabase.from("managed_links").update({ is_active: !cur.is_active }).eq("id", id);
    if (error) throw error;
    await logAudit(i.user, "storage.toggle", "link", id, { is_active: !cur.is_active });
    return i.editReply(`✅ Now ${!cur.is_active ? "active" : "paused"}`);
  }

  if (sub === "delete") {
    if (!i.options.getBoolean("confirm")) return i.editReply("Set `confirm:true`.");
    const id = i.options.getString("id");
    const { error } = await supabase.from("managed_links").delete().eq("id", id);
    if (error) throw error;
    await logAudit(i.user, "storage.delete", "link", id);
    return i.editReply(`🗑️ Deleted`);
  }

  if (sub === "link") {
    const id = i.options.getString("id");
    const { data: l } = await supabase.from("managed_links").select("*").eq("id", id).maybeSingle();
    if (!l) return i.editReply("Not found.");
    const name = l.download_filename || l.object_path.split("/").pop();
    const url = `${process.env.SUPABASE_URL}/functions/v1/download/${encodeURIComponent(name)}`;
    return i.editReply(url);
  }
}
