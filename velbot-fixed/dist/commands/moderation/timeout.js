import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { addModlog } from '../../database/repositories/moderationRepo.js';
import { dispatchGuildLog } from '../../utils/logger.js';
import { canModerate } from '../../utils/permissions.js';
import { buildGuildResponse } from '../../utils/responder.js';
import { formatDuration, parseDuration } from '../../utils/time.js';
export const command = {
    category: 'moderation',
    permissions: [PermissionFlagsBits.ModerateMembers],
    data: new SlashCommandBuilder()
        .setName('timeout')
        .setDescription('Timeout a member for a specified duration')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption((o) => o.setName('member').setDescription('Member to timeout').setRequired(true))
        .addStringOption((o) => o.setName('duration').setDescription('Duration (e.g. 10m, 2h, 1d)').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Reason for timeout')),
    async execute(interaction) {
        if (!interaction.guild)
            return;
        const targetUser = interaction.options.getUser('member', true);
        const durationStr = interaction.options.getString('duration', true);
        const reason = interaction.options.getString('reason') || 'No reason provided';
        const ms = parseDuration(durationStr);
        if (!ms || ms > 28 * 86_400_000) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Invalid Duration', description: 'Provide a valid duration up to 28d (e.g. `10m`, `2h`, `1d`).', tone: 'warning', ephemeral: true }));
            return;
        }
        const target = await interaction.guild.members.fetch(targetUser.id).catch(() => null);
        if (!target) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Not Found', description: 'Member not found.', tone: 'danger', ephemeral: true }));
            return;
        }
        const moderator = await interaction.guild.members.fetch(interaction.user.id);
        const check = canModerate(moderator, target, interaction.guild.members.me);
        if (!check.ok || !target.moderatable) {
            await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Cannot Timeout', description: check.reason || 'Veltrix lacks permission to timeout this member.', tone: 'danger', ephemeral: true }));
            return;
        }
        await target.timeout(ms, `${reason} (by ${interaction.user.tag})`);
        addModlog(interaction.guild.id, 'TIMEOUT', target.id, interaction.user.id, reason, ms);
        await dispatchGuildLog(interaction.guild, 'moderation', {
            title: 'Member Timed Out',
            description: `<@${target.id}> was timed out for **${formatDuration(ms)}** by <@${interaction.user.id}>.\n**Reason:** ${reason}`,
            tone: 'warning',
        });
        await interaction.reply(buildGuildResponse(interaction.guild.id, { title: 'Member Timed Out', description: `Timed out <@${target.id}> for **${formatDuration(ms)}**.\n**Reason:** ${reason}`, tone: 'success' }));
    },
};
//# sourceMappingURL=timeout.js.map