import { supabase } from "./supabase.js";

// admin_id is uuid in the schema; we tag the discord identity in detail.
export async function logAudit(discordUser, action, targetType, targetId, detail = {}) {
  try {
    await supabase.from("admin_audit_log").insert({
      admin_id: null,
      action,
      target_type: targetType,
      target_id: targetId ? String(targetId) : null,
      detail: { via: "discord-bot", discord_id: discordUser.id, discord_tag: discordUser.tag, ...detail },
    });
  } catch (e) {
    console.error("audit log failed", e);
  }
}
