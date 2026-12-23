import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getModlogs } from '../../database/repositories/moderationRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ModerateMembers],
    data: new SlashCommandBuilder()
        .setName('modlogs')
        .setDescription('View moderation logs for the server or a specific member')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption((o) => o.setName('member').setDescription('Filter by member'))
        .addIntegerOption((o) => o.setName('limit').setDescription('Number of logs (1-25)').setMinValue(1).setMaxValue(25)),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const member = interaction.options.getUser('member');
        const limit = interaction.options.getInteger('limit') ?? 10;
        const logs = getModlogs(interaction.guild.id, member?.id, limit);
        if (logs.length === 0) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Moderation Logs', description: 'No moderation logs found.', tone: 'info' }));
            return;
        }
        const lines = logs.map((l) => `• **${l.action}** | Target: <@${l.targetId}> | Mod: <@${l.moderatorId}> | ${l.reason} (<t:${Math.floor(l.createdAt / 1000)}:R>)`);
        await interaction.reply(buildGuildResponse(interaction.guild.id, {
            title: member ? `Moderation Logs — ${member.tag}` : 'Recent Moderation Logs',
            description: lines.join('\n').slice(0, 3900),
            tone: 'info',
        }));
    },
};
//# sourceMappingURL=modlogs.js.map