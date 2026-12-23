import { SlashCommandBuilder } from 'discord.js';
import { buildGuildResponse, createCyberEmbed } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    data: new SlashCommandBuilder()
        .setName('banner')
        .setDescription('Display a user’s profile banner')
        .addUserOption((o) => o.setName('user').setDescription('Target user')),
    async execute(interaction) {
        const target = interaction.options.getUser('user') || interaction.user;
        const fetched = await target.fetch(true);
        const url = fetched.bannerURL({ size: 1024 });
        if (!url) {
            await interaction.reply(buildGuildResponse(interaction.guildId, { title: 'No Banner', description: `${fetched.tag} does not have a profile banner.`, tone: 'info', ephemeral: true }));
            return;
        }
        const embed = createCyberEmbed(`🎨 ${fetched.tag}'s Banner`, `[Download Banner](${url})`, 'primary').setImage(url);
        await interaction.reply({ embeds: [embed] });
    },
};
//# sourceMappingURL=banner.js.map