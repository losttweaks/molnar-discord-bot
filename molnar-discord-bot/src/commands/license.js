import { SlashCommandBuilder, EmbedBuilder } from "discord.js";
import { supabase } from "../lib/supabase.js";
import { logAudit } from "../lib/audit.js";
import { maskKey, fmtRelative, csvAttachment } from "../lib/format.js";
import { generateKey, TIER_DAYS } from "../lib/keys.js";

const TIERS = ["day", "week", "month", "lifetime"];

export const data = new SlashCommandBuilder()
  .setName("license")
  .setDescription("Manage licenses")
  .addSubcommand((s) =>
    s.setName("list").setDescription("List licenses")
      .addStringOption((o) => o.setName("search").setDescription("Substring of key or label"))
      .addStringOption((o) => o.setName("tier").setDescription("Filter tier").addChoices(...TIERS.map((t) => ({ name: t, value: t }))))
      .addBooleanOption((o) => o.setName("active").setDescription("Active only")))
  .addSubcommand((s) =>
    s.setName("show").setDescription("Show one license")
      .addStringOption((o) => o.setName("key").setDescription("License key").setRequired(true)))
  .addSubcommand((s) =>
    s.setName("reveal").setDescription("Show full key + redemptions")
      .addStringOption((o) => o.setName("key").setDescription("License key").setRequired(true)))
  .addSubcommand((s) =>
    s.setName("create").setDescription("Create one license")
      .addStringOption((o) => o.setName("tier").setDescription("Tier").setRequired(true).addChoices(...TIERS.map((t) => ({ name: t, value: t }))))
      .addStringOption((o) => o.setName("label").setDescription("Label"))
      .addStringOption((o) => o.setName("prefix").setDescription("Key prefix"))
      .addIntegerOption((o) => o.setName("duration_days").setDescription("Override days")))
  .addSubcommand((s) =>
    s.setName("generate").setDescription("Generate a batch of keys")
      .addStringOption((o) => o.setName("tier").setDescription("Tier").setRequired(true).addChoices(...TIERS.map((t) => ({ name: t, value: t }))))
      .addIntegerOption((o) => o.setName("count").setDescription("How many").setRequired(true).setMinValue(1).setMaxValue(500))
      .addStringOption((o) => o.setName("prefix").setDescription("Key prefix"))
      .addStringOption((o) => o.setName("note").setDescription("Batch note")))
  .addSubcommand((s) =>
    s.setName("edit").setDescription("Edit a license")
      .addStringOption((o) => o.setName("key").setDescription("Key").setRequired(true))
      .addStringOption((o) => o.setName("label").setDescription("New label"))
      .addStringOption((o) => o.setName("tier").setDescription("New tier").addChoices(...TIERS.map((t) => ({ name: t, value: t }))))
      .addBooleanOption((o) => o.setName("active").setDescription("Active")))
  .addSubcommand((s) =>
    s.setName("extend").setDescription("Extend expiry")
      .addStringOption((o) => o.setName("key").setDescription("Key").setRequired(true))
      .addIntegerOption((o) => o.setName("days").setDescription("Days to add").setRequired(true)))
  .addSubcommand((s) =>
    s.setName("freeze").setDescription("Freeze a license")
      .addStringOption((o) => o.setName("key").setDescription("Key").setRequired(true))
      .addStringOption((o) => o.setName("reason").setDescription("Reason").setRequired(true)))
  .addSubcommand((s) =>
    s.setName("unfreeze").setDescription("Unfreeze a license")
      .addStringOption((o) => o.setName("key").setDescription("Key").setRequired(true)))
  .addSubcommand((s) =>
    s.setName("reset-hwid").setDescription("Clear HWID")
      .addStringOption((o) => o.setName("key").setDescription("Key").setRequired(true))
      .addBooleanOption((o) => o.setName("confirm").setDescription("Confirm").setRequired(true)))
  .addSubcommand((s) =>
    s.setName("delete").setDescription("Delete a license")
      .addStringOption((o) => o.setName("key").setDescription("Key").setRequired(true))
      .addBooleanOption((o) => o.setName("confirm").setDescription("Confirm").setRequired(true)));

export async function execute(i) {
  const sub = i.options.getSubcommand();
  await i.deferReply({ ephemeral: true });

  if (sub === "list") {
    const search = i.options.getString("search");
    const tier = i.options.getString("tier");
    const active = i.options.getBoolean("active");
    let q = supabase.from("licenses").select("*").order("created_at", { ascending: false }).limit(500);
    if (tier) q = q.eq("tier", tier);
    if (active !== null) q = q.eq("active", active);
    if (search) q = q.or(`key.ilike.%${search}%,label.ilike.%${search}%`);
    const { data: rows, error } = await q;
    if (error) throw error;
    if (!rows.length) return i.editReply("No licenses found.");
    const top = rows.slice(0, 10).map((r) =>
      `\`${maskKey(r.key)}\` · ${r.tier ?? "—"} · ${r.active ? "✅" : "❌"}${r.frozen ? " ❄️" : ""} · ${r.label ?? ""} · seen ${fmtRelative(r.last_seen)}`
    ).join("\n");
    return i.editReply({
      content: `**${rows.length} licenses** (showing 10)\n${top}`,
      files: rows.length > 10 ? [csvAttachment(rows, "licenses.csv")] : [],
    });
  }

  if (sub === "show" || sub === "reveal") {
    const key = i.options.getString("key");
    const { data: lic, error } = await supabase.from("licenses").select("*").eq("key", key).maybeSingle();
    if (error) throw error;
    if (!lic) return i.editReply("Not found.");
    const { data: reds } = await supabase.from("key_redemptions").select("user_id,redeemed_at").eq("license_key", key);
    const e = new EmbedBuilder()
      .setTitle(sub === "reveal" ? lic.key : maskKey(lic.key))
      .setColor(lic.frozen ? 0x60a5fa : lic.active ? 0x22c55e : 0xef4444)
      .addFields(
        { name: "Tier", value: String(lic.tier ?? "—"), inline: true },
        { name: "Active", value: lic.active ? "yes" : "no", inline: true },
        { name: "Frozen", value: lic.frozen ? `yes (${lic.frozen_reason ?? ""})` : "no", inline: true },
        { name: "Label", value: lic.label ?? "—", inline: true },
        { name: "HWID", value: lic.hwid ?? "—", inline: true },
        { name: "Expires", value: lic.expires_at ?? "—", inline: true },
        { name: "Last seen", value: fmtRelative(lic.last_seen), inline: true },
        { name: "Activated", value: fmtRelative(lic.activated_at), inline: true },
        { name: "Redemptions", value: String(reds?.length ?? 0), inline: true },
      );
    return i.editReply({ embeds: [e] });
  }

  if (sub === "create") {
    const tier = i.options.getString("tier");
    const label = i.options.getString("label");
    const prefix = i.options.getString("prefix") ?? null;
    const duration = i.options.getInteger("duration_days") ?? TIER_DAYS[tier];
    const key = generateKey(prefix ?? "");
    const { error } = await supabase.from("licenses").insert({
      key, tier, label, prefix, duration_days: duration, active: true, frozen: false,
    });
    if (error) throw error;
    await logAudit(i.user, "license.create", "license", key, { tier });
    return i.editReply(`✅ Created \`${key}\``);
  }

  if (sub === "generate") {
    const tier = i.options.getString("tier");
    const count = i.options.getInteger("count");
    const prefix = i.options.getString("prefix") ?? null;
    const note = i.options.getString("note") ?? null;
    const duration = TIER_DAYS[tier];
    const { data: batch, error: be } = await supabase.from("key_batches")
      .insert({ tier, count, prefix, note }).select().single();
    if (be) throw be;
    const rows = Array.from({ length: count }, () => ({
      key: generateKey(prefix ?? ""), tier, prefix, duration_days: duration,
      active: true, frozen: false, batch_id: batch.id,
    }));
    const { error } = await supabase.from("licenses").insert(rows);
    if (error) throw error;
    await logAudit(i.user, "license.generate", "batch", batch.id, { tier, count });
    return i.editReply({
      content: `✅ Generated **${count}** ${tier} keys (batch \`${batch.id}\`).`,
      files: [csvAttachment(rows.map((r) => ({ key: r.key })), `batch-${batch.id}.csv`)],
    });
  }

  if (sub === "edit") {
    const key = i.options.getString("key");
    const patch = {};
    for (const f of ["label", "tier"]) {
      const v = i.options.getString(f); if (v !== null) patch[f] = v;
    }
    const active = i.options.getBoolean("active"); if (active !== null) patch.active = active;
    if (!Object.keys(patch).length) return i.editReply("Nothing to update.");
    const { error } = await supabase.from("licenses").update(patch).eq("key", key);
    if (error) throw error;
    await logAudit(i.user, "license.edit", "license", key, patch);
    return i.editReply(`✅ Updated \`${maskKey(key)}\``);
  }

  if (sub === "extend") {
    const key = i.options.getString("key");
    const days = i.options.getInteger("days");
    const { data: lic } = await supabase.from("licenses").select("expires_at").eq("key", key).maybeSingle();
    if (!lic) return i.editReply("Not found.");
    const base = lic.expires_at ? new Date(lic.expires_at) : new Date();
    base.setDate(base.getDate() + days);
    const { error } = await supabase.from("licenses").update({ expires_at: base.toISOString() }).eq("key", key);
    if (error) throw error;
    await logAudit(i.user, "license.extend", "license", key, { days });
    return i.editReply(`✅ New expiry: ${base.toISOString()}`);
  }

  if (sub === "freeze") {
    const key = i.options.getString("key");
    const reason = i.options.getString("reason");
    const { error } = await supabase.from("licenses").update({
      frozen: true, frozen_at: new Date().toISOString(), frozen_reason: reason,
    }).eq("key", key);
    if (error) throw error;
    await logAudit(i.user, "license.freeze", "license", key, { reason });
    return i.editReply(`❄️ Frozen \`${maskKey(key)}\``);
  }

  if (sub === "unfreeze") {
    const key = i.options.getString("key");
    const { error } = await supabase.from("licenses").update({
      frozen: false, frozen_at: null, frozen_reason: null,
    }).eq("key", key);
    if (error) throw error;
    await logAudit(i.user, "license.unfreeze", "license", key);
    return i.editReply(`☀️ Unfrozen \`${maskKey(key)}\``);
  }

  if (sub === "reset-hwid") {
    if (!i.options.getBoolean("confirm")) return i.editReply("Set `confirm:true`.");
    const key = i.options.getString("key");
    const { error } = await supabase.from("licenses").update({
      hwid: null, last_hwid_reset_at: new Date().toISOString(),
    }).eq("key", key);
    if (error) throw error;
    await logAudit(i.user, "license.reset_hwid", "license", key);
    return i.editReply(`✅ HWID cleared for \`${maskKey(key)}\``);
  }

  if (sub === "delete") {
    if (!i.options.getBoolean("confirm")) return i.editReply("Set `confirm:true`.");
    const key = i.options.getString("key");
    const { error } = await supabase.from("licenses").delete().eq("key", key);
    if (error) throw error;
    await logAudit(i.user, "license.delete", "license", key);
    return i.editReply(`🗑️ Deleted \`${maskKey(key)}\``);
  }
}
