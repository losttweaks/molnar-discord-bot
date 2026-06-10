import { SlashCommandBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { maskKey, fmtRelative } from "../lib/format.js";

export const data = new SlashCommandBuilder()
  .setName("tools").setDescription("Search tools")
  .addSubcommand((s) => s.setName("hwid-search").setDescription("Find licenses by HWID")
    .addStringOption((o) => o.setName("hwid").setDescription("hwid").setRequired(true)))
  .addSubcommand((s) => s.setName("ip-search").setDescription("Find auth attempts by IP")
    .addStringOption((o) => o.setName("ip").setDescription("ip").setRequired(true)))
  .addSubcommand((s) => s.setName("key-search").setDescription("Find licenses by key/label")
    .addStringOption((o) => o.setName("query").setDescription("substring").setRequired(true)));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "hwid-search") {
    const hwid = i.options.getString("hwid");
    const { data: rows } = await supabase.from("licenses").select("*").eq("hwid", hwid).limit(50);
    if (!rows?.length) return i.editReply("No matches.");
    return i.editReply(rows.map((r) => `\`${maskKey(r.key)}\` · ${r.tier ?? "—"} · seen ${fmtRelative(r.last_seen)}`).join("\n"));
  }

  if (sub === "ip-search") {
    const ip = i.options.getString("ip");
    const { data: rows } = await supabase.from("auth_activity").select("*").eq("ip", ip)
      .order("created_at", { ascending: false }).limit(25);
    if (!rows?.length) return i.editReply("No matches.");
    return i.editReply(rows.map((r) => `${r.success ? "✅" : "❌"} ${maskKey(r.key ?? "")} · ${fmtRelative(r.created_at)}`).join("\n"));
  }

  if (sub === "key-search") {
    const q = i.options.getString("query");
    const { data: rows } = await supabase.from("licenses").select("*")
      .or(`key.ilike.%${q}%,label.ilike.%${q}%`).limit(25);
    if (!rows?.length) return i.editReply("No matches.");
    return i.editReply(rows.map((r) => `\`${maskKey(r.key)}\` · ${r.label ?? ""}`).join("\n"));
  }
}
