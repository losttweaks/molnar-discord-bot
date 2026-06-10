import { SlashCommandBuilder, EmbedBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";

export const data = new SlashCommandBuilder()
  .setName("ip").setDescription("IP intel")
  .addSubcommand((s) => s.setName("lookup").setDescription("Lookup IP")
    .addStringOption((o) => o.setName("ip").setDescription("ip").setRequired(true)));

export async function execute(i) {
  await i.deferReply({ ephemeral: true });
  const ip = i.options.getString("ip");
  const { data: row } = await supabase.from("ip_intel").select("*").eq("ip", ip).maybeSingle();
  if (!row) return i.editReply("No cached intel for that IP.");
  const e = new EmbedBuilder().setTitle(`IP ${ip}`).setColor(row.risk_score >= 70 ? 0xef4444 : 0x22c55e).addFields(
    { name: "Country", value: row.country ?? "—", inline: true },
    { name: "Risk", value: String(row.risk_score ?? "—"), inline: true },
    { name: "VPN", value: row.is_vpn ? "yes" : "no", inline: true },
    { name: "Proxy", value: row.is_proxy ? "yes" : "no", inline: true },
    { name: "Tor", value: row.is_tor ? "yes" : "no", inline: true },
    { name: "ASN", value: row.asn ?? "—", inline: true },
    { name: "Provider", value: row.provider ?? "—" },
  );
  return i.editReply({ embeds: [e] });
}
