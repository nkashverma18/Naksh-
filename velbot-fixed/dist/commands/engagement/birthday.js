import { SlashCommandBuilder } from 'discord.js';
import { setBirthday } from '../../database/repositories/engagementRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'engagement',
    data: new SlashCommandBuilder()
        .setName('birthday')
        .setDescription('Set your birthday for server announcements')
        .addIntegerOption((o) => o.setName('month').setDescription('Month (1-12)').setRequired(true).setMinValue(1).setMaxValue(12))
        .addIntegerOption((o) => o.setName('day').setDescription('Day (1-31)').setRequired(true).setMinValue(1).setMaxValue(31)),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const month = interaction.options.getInteger('month', true);
        const day = interaction.options.getInteger('day', true);
        setBirthday(interaction.guild.id, interaction.user.id, month, day);
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: '🎂 Birthday Saved', description: `Saved your birthday as **${month}/${day}**.`, tone: 'success', ephemeral: true }));
    },
};
//# sourceMappingURL=birthday.js.map