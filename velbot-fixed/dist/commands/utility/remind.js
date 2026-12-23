import { SlashCommandBuilder } from 'discord.js';
import { createReminder } from '../../database/repositories/engagementRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
import { formatDuration, parseDuration } from '../../utils/time.js';
export const command = {
    category: 'utility',
    data: new SlashCommandBuilder()
        .setName('remind')
        .setDescription('Set a persistent reminder')
        .addStringOption((o) => o.setName('in').setDescription('Time from now (e.g. 10m, 2h, 1d)').setRequired(true))
        .addStringOption((o) => o.setName('message').setDescription('Reminder message').setRequired(true)),
    async execute(interaction) {
        const durationStr = interaction.options.getString('in', true);
        const message = interaction.options.getString('message', true);
        const ms = parseDuration(durationStr);
        if (!ms || ms < 5000) {
            await interaction.reply(buildGuildResponse(interaction.guildId, { title: 'Invalid Time', description: 'Provide a valid duration (e.g. `10m`, `2h`, `1d`).', tone: 'warning', ephemeral: true }));
            return;
        }
        const remindAt = Date.now() + ms;
        createReminder(interaction.user.id, interaction.guildId, interaction.channelId, message, remindAt);
        await interaction.reply(buildGuildResponse(interaction.guildId, {
            title: '⏰ Reminder Set',
            description: `I'll remind you in **${formatDuration(ms)}** (<t:${Math.floor(remindAt / 1000)}:R>): ${message}`,
            tone: 'success',
            ephemeral: true,
        }));
    },
};
//# sourceMappingURL=remind.js.map