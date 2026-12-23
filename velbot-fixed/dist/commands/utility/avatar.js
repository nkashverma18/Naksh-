import { SlashCommandBuilder } from 'discord.js';
import { createCyberEmbed } from '../../utils/responder.js';
export const command = {
    category: 'utility',
    data: new SlashCommandBuilder()
        .setName('avatar')
        .setDescription('Display a user’s avatar')
        .addUserOption((o) => o.setName('user').setDescription('Target user')),
    async execute(interaction) {
        const user = interaction.options.getUser('user') || interaction.user;
        const url = user.displayAvatarURL({ size: 1024 });
        const embed = createCyberEmbed(`🖼️ ${user.tag}'s Avatar`, `[Download Image](${url})`, 'primary').setImage(url);
        await interaction.reply({ embeds: [embed] });
    },
};
//# sourceMappingURL=avatar.js.map