import { SlashCommandBuilder, EmbedBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";

export const data = new SlashCommandBuilder()
  .setName("stats").setDescription("Stats")
  .addSubcommand((s) => s.setName("overview").setDescription("Overview")
    .addStringOption((o) => o.setName("range").setDescription("range").addChoices(
      { name: "24h", value: "24h" }, { name: "7d", value: "7d" }, { name: "30d", value: "30d" })))
  .addSubcommand((s) => s.setName("tiers").setDescription("License tier breakdown"));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "overview") {
    const range = i.options.getString("range") ?? "24h";
    const ms = range === "24h" ? 86400_000 : range === "7d" ? 7 * 86400_000 : 30 * 86400_000;
    const since = new Date(Date.now() - ms).toISOString();

    const [auths, licenses, sessions, bans] = await Promise.all([
      supabase.from("auth_activity").select("success", { count: "exact", head: false }).gte("created_at", since),
      supabase.from("licenses").select("active,frozen", { count: "exact", head: false }),
      supabase.from("active_sessions").select("killed", { count: "exact", head: false }).eq("killed", false),
      supabase.from("bans").select("id", { count: "exact", head: true }),
    ]);
    const ok = (auths.data ?? []).filter((r) => r.success).length;
    const fail = (auths.data ?? []).filter((r) => !r.success).length;
    const active = (licenses.data ?? []).filter((r) => r.active).length;
    const frozen = (licenses.data ?? []).filter((r) => r.frozen).length;

    const e = new EmbedBuilder().setTitle(`Stats (${range})`).setColor(0x6366f1).addFields(
      { name: "Auth ✅", value: String(ok), inline: true },
      { name: "Auth ❌", value: String(fail), inline: true },
      { name: "Live sessions", value: String(sessions.count ?? 0), inline: true },
      { name: "Licenses", value: String(licenses.count ?? 0), inline: true },
      { name: "Active", value: String(active), inline: true },
      { name: "Frozen", value: String(frozen), inline: true },
      { name: "Bans", value: String(bans.count ?? 0), inline: true },
    );
    return i.editReply({ embeds: [e] });
  }

  if (sub === "tiers") {
    const { data: rows } = await supabase.from("licenses").select("tier");
    const counts = {};
    for (const r of rows ?? []) counts[r.tier ?? "—"] = (counts[r.tier ?? "—"] ?? 0) + 1;
    return i.editReply(Object.entries(counts).map(([k, v]) => `**${k}**: ${v}`).join("\n") || "—");
  }
}
