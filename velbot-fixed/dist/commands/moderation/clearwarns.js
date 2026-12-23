import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog, clearWarnings } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ModerateMembers],
    data: new SlashCommandBuilder()
        .setName('clearwarns')
        .setDescription('Clear all warnings for a member')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member whose warnings to clear').setRequired(true)),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const target = interaction.options.getUser('member', true);
        const removed = clearWarnings(interaction.guild.id, target.id);
        addModlog(interaction.guild.id, 'CLEAR_WARNINGS', target.id, interaction.user.id, `Cleared ${removed} warning(s)`);
        await dispatchGuildLog(interaction.guild, 'moderation', {
            title: 'Warnings Cleared',
            description: `Cleared **${removed}** warning(s) for <@${target.id}> by <@${interaction.user.id}>.`,
            tone: 'info',
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Warnings Cleared', description: `Cleared **${removed}** warning(s) for <@${target.id}>.`, tone: 'success' }));
    },
};
//# sourceMappingURL=clearwarns.js.map