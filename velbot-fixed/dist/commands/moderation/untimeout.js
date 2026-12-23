import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ModerateMembers],
    data: new SlashCommandBuilder()
        .setName('untimeout')
        .setDescription('Remove an active timeout from a member')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member to untimeout').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const reason = interaction.options.getString('reason') || 'Timeout removed';
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: 'Member not found.', tone: 'danger', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const check = canModerate(moderator, target, interaction.guild.members.me);
        if (!check.ok || !target.moderatable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Untimeout', description: check.reason || 'Missing permissions.', tone: 'danger', ephemeral: true }));
            return;
        }
        await target.timeout(null, `${reason} (by ${interaction.user.tag})`);
        addModlog(interaction.guild.id, 'UNTIMEOUT', target.id, interaction.user.id, reason);
        await dispatchGuildLog(interaction.guild, 'moderation', {
            title: 'Timeout Removed',
            description: `Timeout removed for <@${target.id}> by <@${interaction.user.id}>.`,
            tone: 'success',
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Timeout Removed', description: `Removed timeout from <@${target.id}>.`, tone: 'success' }));
    },
};
//# sourceMappingURL=untimeout.js.map