import { SlashCommandBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { logAudit } from "../lib/audit.js";
import { csvAttachment } from "../lib/format.js";

const ROLES = ["admin", "moderator", "user"];

export const data = new SlashCommandBuilder()
  .setName("user").setDescription("Users & roles")
  .addSubcommand((s) => s.setName("list").setDescription("List users")
    .addStringOption((o) => o.setName("search").setDescription("username/display"))
    .addStringOption((o) => o.setName("role").setDescription("Filter").addChoices(...ROLES.map((r) => ({ name: r, value: r })))))
  .addSubcommand((s) => s.setName("info").setDescription("User info")
    .addStringOption((o) => o.setName("user_id").setDescription("uuid").setRequired(true)))
  .addSubcommand((s) => s.setName("role").setDescription("Add/remove role")
    .addStringOption((o) => o.setName("user_id").setDescription("uuid").setRequired(true))
    .addStringOption((o) => o.setName("role").setDescription("role").setRequired(true).addChoices(...ROLES.map((r) => ({ name: r, value: r }))))
    .addStringOption((o) => o.setName("action").setDescription("add/remove").setRequired(true)
      .addChoices({ name: "add", value: "add" }, { name: "remove", value: "remove" })));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "list") {
    const search = i.options.getString("search");
    const role = i.options.getString("role");
    let userIds = null;
    if (role) {
      const { data: rows } = await supabase.from("user_roles").select("user_id").eq("role", role);
      userIds = (rows ?? []).map((r) => r.user_id);
      if (!userIds.length) return i.editReply("None.");
    }
    let q = supabase.from("profiles").select("*").limit(500);
    if (userIds) q = q.in("id", userIds);
    if (search) q = q.or(`username.ilike.%${search}%,display_name.ilike.%${search}%`);
    const { data: rows, error } = await q;
    if (error) throw error;
    if (!rows.length) return i.editReply("No users.");
    const top = rows.slice(0, 15).map((u) => `\`${u.id.slice(0, 8)}\` ${u.username ?? "—"} (${u.display_name ?? "—"})`).join("\n");
    return i.editReply({
      content: `**${rows.length} users**\n${top}`,
      files: rows.length > 15 ? [csvAttachment(rows, "users.csv")] : [],
    });
  }

  if (sub === "info") {
    const id = i.options.getString("user_id");
    const [{ data: prof }, { data: roles }, { data: reds }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", id),
      supabase.from("key_redemptions").select("license_key,redeemed_at").eq("user_id", id),
    ]);
    if (!prof) return i.editReply("Not found.");
    return i.editReply(
      `**${prof.username ?? "—"}** (${prof.display_name ?? "—"})\n` +
      `ID: \`${prof.id}\`\n` +
      `Roles: ${(roles ?? []).map((r) => r.role).join(", ") || "—"}\n` +
      `Redemptions: ${reds?.length ?? 0}`
    );
  }

  if (sub === "role") {
    const id = i.options.getString("user_id");
    const role = i.options.getString("role");
    const action = i.options.getString("action");
    if (action === "add") {
      const { error } = await supabase.from("user_roles").insert({ user_id: id, role });
      if (error && !`${error.message}`.includes("duplicate")) throw error;
    } else {
      const { error } = await supabase.from("user_roles").delete().eq("user_id", id).eq("role", role);
      if (error) throw error;
    }
    await logAudit(i.user, `user.role.${action}`, "user", id, { role });
    return i.editReply(`✅ ${action} ${role} for \`${id.slice(0, 8)}\``);
  }
}
