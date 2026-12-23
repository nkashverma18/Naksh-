import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getWarnings } from '../../database/repositories/moderationRepo.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ModerateMembers],
    data: new SlashCommandBuilder()
        .setName('warnings')
        .setDescription('View warnings for a member')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member to check').setRequired(true)),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const target = interaction.options.getUser('member', true);
        const list = getWarnings(interaction.guild.id, target.id);
        if (list.length === 0) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'No Warnings', description: `<@${target.id}> has a clean record.`, tone: 'success' }));
            return;
        }
        const lines = list.slice(0, 15).map((w, idx) => `**#${idx + 1}** (<t:${Math.floor(w.createdAt / 1000)}:R>) — ${w.reason} *(by <@${w.moderatorId}>)*`);
        await interaction.reply(buildGuildResponse(interaction.guild.id, {
            title: `Warnings for ${target.tag} (${list.length})`,
            description: lines.join('\n'),
            tone: 'warning',
        }));
    },
};
//# sourceMappingURL=warnings.js.map