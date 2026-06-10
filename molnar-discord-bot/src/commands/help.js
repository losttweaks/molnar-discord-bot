import { SlashCommandBuilder, EmbedBuilder } from "discord.js";

export const data = new SlashCommandBuilder().setName("help").setDescription("List all bot commands");

export async function execute(i) {
  const e = new EmbedBuilder().setTitle("Molnar Admin Bot").setColor(0x6366f1).setDescription([
    "**/license** list / show / reveal / create / generate / edit / extend / freeze / unfreeze / reset-hwid / delete",
    "**/session** list / kill / killall",
    "**/ban** list / add / remove",
    "**/hwid** pending / approve / deny",
    "**/user** list / info / role",
    "**/version** list / create / set-latest / delete",
    "**/storage** list / create / toggle / delete / link",
    "**/activity** auth / audit",
    "**/ip** lookup",
    "**/stats** overview / tiers",
    "**/status** current / post",
    "**/tools** hwid-search / ip-search / key-search",
    "",
    "Destructive actions need `confirm:true`. All replies are private.",
  ].join("\n"));
  await i.reply({ embeds: [e], ephemeral: true });
}
