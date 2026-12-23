import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { buildGuildResponse } from '../../utils/responder.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.BanMembers],
    data: new SlashCommandBuilder()
        .setName('unban')
        .setDescription('Unban a user by their Discord ID')
        .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
        .addStringOption((o) => o.setName('user_id').setDescription('Discord user ID to unban').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason for unban')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const userId = interaction.options.getString('user_id', true).trim();
        const reason = interaction.options.getString('reason') || 'No reason provided';
        const ban = await interaction.guild.bans.fetch(userId).catch(() => null);
        if (!ban) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Banned', description: `User ID \`${userId}\` is not banned in this server.`, tone: 'warning', ephemeral: true }));
            return;
        }
        await interaction.guild.members.unban(userId, `${reason} (by ${interaction.user.tag})`);
        addModlog(interaction.guild.id, 'UNBAN', userId, interaction.user.id, reason);
        await dispatchGuildLog(interaction.guild, 'moderation', {
            title: 'User Unbanned',
            description: `\`${ban.user.tag}\` (\`${userId}\`) was unbanned by <@${interaction.user.id}>.\n**Reason:** ${reason}`,
            tone: 'success',
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'User Unbanned', description: `Unbanned **${ban.user.tag}** (\`${userId}\`).`, tone: 'success' }));
    },
};
//# sourceMappingURL=unban.js.map