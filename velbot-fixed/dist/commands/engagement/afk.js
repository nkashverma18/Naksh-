import { SlashCommandBuilder } from 'discord.js';
import { setAfk } from '../../database/repositories/engagementRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'engagement',
    data: new SlashCommandBuilder()
        .setName('afk')
        .setDescription('Set your AFK status')
        .addStringOption((o) => o.setName('reason').setDescription('AFK reason')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const reason = interaction.options.getString('reason') || 'AFK';
        setAfk(interaction.guild.id, interaction.user.id, reason);
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'AFK Enabled', description: `I've set your AFK status: **${reason}**`, tone: 'info' }));
    },
};
//# sourceMappingURL=afk.js.map