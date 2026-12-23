import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.BanMembers],
    data: new SlashCommandBuilder()
        .setName('softban')
        .setDescription('Ban and immediately unban a member to clear their recent messages')
        .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member to softban').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason for softban')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const reason = interaction.options.getString('reason') || 'Softban';
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: 'Member not found in this server.', tone: 'danger', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const check = canModerate(moderator, target, interaction.guild.members.me);
        if (!check.ok || !target.bannable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Softban', description: check.reason || 'Veltrix lacks permission to ban this member.', tone: 'danger', ephemeral: true }));
            return;
        }
        await target.ban({ deleteMessageSeconds: 7 * 86400, reason: `Softban: ${reason} (by ${interaction.user.tag})` });
        await interaction.guild.members.unban(target.id, 'Softban automatic unban');
        addModlog(interaction.guild.id, 'SOFTBAN', target.id, interaction.user.id, reason);
        await dispatchGuildLog(interaction.guild, 'moderation', {
            title: 'Member Softbanned',
            description: `<@${target.id}> was softbanned by <@${interaction.user.id}>.\n**Reason:** ${reason}`,
            tone: 'warning',
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Member Softbanned', description: `Softbanned <@${target.id}> and cleared recent messages.\n**Reason:** ${reason}`, tone: 'success' }));
    },
};
//# sourceMappingURL=softban.js.map