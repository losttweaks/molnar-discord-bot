import "dotenv/config";

const ADMINS = new Set(
  (process.env.ADMIN_DISCORD_IDS || "").split(",").map((s) => s.trim()).filter(Boolean)
);

export function isAdmin(discordId) {
  return ADMINS.has(discordId);
}

export async function assertAdmin(interaction) {
  if (!isAdmin(interaction.user.id)) {
    await interaction.reply({ content: "⛔ Not authorized.", ephemeral: true });
    throw new Error("unauthorized");
  }
}
